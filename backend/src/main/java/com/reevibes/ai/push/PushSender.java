package com.reevibes.ai.push;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * Sends new shop notifications to browsers and phones. The admin's own messages go out on the next round. Automatic
 * ones wait a few minutes, so ten products added in a row reach people as one message.
 */
@Service
public class PushSender {

    private static final Logger log = LoggerFactory.getLogger(PushSender.class);
    private static final int BATCH = 50;
    /** Browsers refuse messages over 4096 bytes including the encryption around them. */
    private static final int MAX_BYTES = 3900;

    private final JdbcTemplate jdbc;
    private final PushSubscriptionStore subscriptions;
    private final PushGateway gateway;
    private final AppDevices devices;
    private final AppGateway app;
    private final ObjectMapper json;

    public PushSender(JdbcTemplate jdbc, PushSubscriptionStore subscriptions, PushGateway gateway,
                      AppDevices devices, AppGateway app, ObjectMapper json) {
        this.jdbc = jdbc;
        this.subscriptions = subscriptions;
        this.gateway = gateway;
        this.devices = devices;
        this.app = app;
        this.json = json;
    }

    @Scheduled(fixedDelayString = "${app.push.interval-ms:30000}", initialDelayString = "${app.push.interval-ms:30000}")
    public void sendDue() {
        try {
            claimDue().forEach(this::deliver);
        } catch (RuntimeException e) {
            log.error("Notifications could not be sent to browsers", e);
        }
    }

    @Scheduled(cron = "0 20 3 * * *")
    public void removeOld() {
        jdbc.update("DELETE FROM public.shop_notifications WHERE created_at < now() - interval '60 days'");
    }

    /** Marked before sending: a restart may lose a message, but never sends one twice. */
    private List<PushMessage> claimDue() {
        return jdbc.query("""
                UPDATE public.shop_notifications SET pushed_at = now() WHERE id IN (
                  SELECT id FROM public.shop_notifications
                  WHERE pushed_at IS NULL AND created_at > now() - interval '1 day'
                    AND (source = 'admin' OR kind IN ('order', 'review') OR user_id IS NOT NULL AND kind = 'info' OR created_at < now() - interval '3 minutes')
                  ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)
                RETURNING id::text, kind, title, body, link, image, item_id, user_id
                """, (row, index) -> new PushMessage(row.getString(1), row.getString(2), row.getString(3),
                row.getString(4), row.getString(5), row.getString(6), row.getString(7), row.getString(8)));
    }

    private void deliver(PushMessage message) {
        List<PushGateway.Result> phones = app.isReady() ? toPhones(message) : List.of();
        List<PushGateway.Result> browsers = toBrowsers(message);
        jdbc.update("UPDATE public.shop_notifications SET sent_browsers = ?, sent_phones = ?, send_failures = ? WHERE id = ?::uuid",
                count(browsers, PushGateway.Result.SENT), count(phones, PushGateway.Result.SENT),
                count(browsers, PushGateway.Result.FAILED) + count(phones, PushGateway.Result.FAILED), message.id());
        log.info("Notification {} handed to {} browsers and {} phones", message.id(), browsers.size(), phones.size());
    }

    private List<PushGateway.Result> toBrowsers(PushMessage message) {
        byte[] content = write(message);
        return inBatches(subscriptions.receiversOf(message), receiver -> gateway.send(receiver, content),
                receiver -> subscriptions.forget(receiver.endpoint()));
    }

    private List<PushGateway.Result> toPhones(PushMessage message) {
        return inBatches(devices.receiversOf(message), device -> app.send(device, message), devices::forget);
    }

    /** Addresses that no longer exist are forgotten on the way. */
    private static <T> List<PushGateway.Result> inBatches(List<T> receivers,
            Function<T, CompletableFuture<PushGateway.Result>> send, Consumer<T> forget) {
        List<PushGateway.Result> results = new ArrayList<>();
        for (int start = 0; start < receivers.size(); start += BATCH) {
            List<T> batch = receivers.subList(start, Math.min(receivers.size(), start + BATCH));
            List<CompletableFuture<PushGateway.Result>> sent = batch.stream().map(send).toList();
            for (int i = 0; i < batch.size(); i++) {
                PushGateway.Result result = sent.get(i).join();
                if (result == PushGateway.Result.GONE) {
                    forget.accept(batch.get(i));
                }
                results.add(result);
            }
        }
        return results;
    }

    private static int count(List<PushGateway.Result> results, PushGateway.Result wanted) {
        return (int) results.stream().filter(wanted::equals).count();
    }

    private byte[] write(PushMessage message) {
        Map<String, String> content = new LinkedHashMap<>();
        content.put("id", message.id());
        content.put("title", message.title());
        content.put("body", message.body());
        content.put("link", message.link());
        content.put("image", message.image());
        try {
            byte[] bytes = json.writeValueAsBytes(content);
            if (bytes.length <= MAX_BYTES) {
                return bytes;
            }
            content.remove("image");
            return json.writeValueAsBytes(content);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("A notification could not be written", e);
        }
    }
}
