package com.reevibes.ai.push;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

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
                    AND (source = 'admin' OR kind IN ('order', 'review') OR created_at < now() - interval '3 minutes')
                  ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)
                RETURNING id::text, kind, title, body, link, image, item_id, user_id
                """, (row, index) -> new PushMessage(row.getString(1), row.getString(2), row.getString(3),
                row.getString(4), row.getString(5), row.getString(6), row.getString(7), row.getString(8)));
    }

    private void deliver(PushMessage message) {
        if (app.isReady()) {
            deliverToPhones(message);
        }
        List<PushSubscription> receivers = subscriptions.receiversOf(message);
        byte[] content = write(message);
        for (int start = 0; start < receivers.size(); start += BATCH) {
            List<PushSubscription> batch = receivers.subList(start, Math.min(receivers.size(), start + BATCH));
            CompletableFuture.allOf(batch.stream()
                    .map(receiver -> gateway.send(receiver, content).thenAccept(result -> {
                        if (result == PushGateway.Result.GONE) {
                            subscriptions.forget(receiver.endpoint());
                        }
                    }))
                    .toArray(CompletableFuture[]::new)).join();
        }
        log.info("Notification {} handed to {} browsers", message.id(), receivers.size());
    }

    private void deliverToPhones(PushMessage message) {
        List<String> receivers = devices.receiversOf(message);
        for (int start = 0; start < receivers.size(); start += BATCH) {
            CompletableFuture.allOf(receivers.subList(start, Math.min(receivers.size(), start + BATCH)).stream()
                    .map(device -> app.send(device, message).thenAccept(result -> {
                        if (result == PushGateway.Result.GONE) {
                            devices.forget(device);
                        }
                    }))
                    .toArray(CompletableFuture[]::new)).join();
        }
        log.info("Notification {} handed to {} phones", message.id(), receivers.size());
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
