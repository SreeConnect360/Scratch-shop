package com.reevibes.ai.push;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.security.GeneralSecurityException;
import java.util.List;
import java.util.Locale;

/** Which browsers belong to which customer. */
@Repository
public class PushSubscriptionStore {

    private static final int MAX_ENDPOINT = 1000;
    private static final int SECRET_BYTES = 16;
    private static final int BROWSERS_PER_CUSTOMER = 10;
    /** The server calls these addresses, so only the browser makers' own services are accepted. */
    private static final List<String> SERVICES = List.of("fcm.googleapis.com", "push.services.mozilla.com",
            "notify.windows.com", "push.apple.com");

    private final JdbcTemplate jdbc;

    public PushSubscriptionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void save(String customerId, PushSubscription subscription) {
        requireUsable(subscription);
        // The browser may have been used by another account before.
        jdbc.update("""
                INSERT INTO private.push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
                ON CONFLICT (endpoint) DO UPDATE
                SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now()
                """, subscription.endpoint(), customerId, subscription.p256dh(), subscription.auth());
        jdbc.update("""
                DELETE FROM private.push_subscriptions WHERE endpoint IN (
                  SELECT endpoint FROM private.push_subscriptions WHERE user_id = ?
                  ORDER BY created_at DESC OFFSET ?)
                """, customerId, BROWSERS_PER_CUSTOMER);
    }

    /** The push service said this browser no longer listens. Browsers that sign out end up here too. */
    void forget(String endpoint) {
        jdbc.update("DELETE FROM private.push_subscriptions WHERE endpoint = ?", endpoint);
    }

    public int countCustomers() {
        Integer count = jdbc.queryForObject("SELECT count(DISTINCT user_id) FROM private.push_subscriptions", Integer.class);
        return count == null ? 0 : count;
    }

    /** Someone told about a price drop in their bag does not also get the message for everyone. */
    List<PushSubscription> receiversOf(PushMessage message) {
        return jdbc.query("""
                SELECT s.endpoint, s.p256dh, s.auth
                FROM private.push_subscriptions s JOIN public.customer_accounts c ON c.id = s.user_id
                WHERE lower(coalesce(c.status, '')) <> 'suspended'
                  AND (?::text IS NULL OR s.user_id = ?)
                  AND NOT (? = 'sale' AND EXISTS (
                    SELECT 1 FROM public.shop_notifications own
                    WHERE own.kind = 'price_drop' AND own.item_id = ? AND own.user_id = s.user_id))
                """, (row, index) -> new PushSubscription(row.getString(1), row.getString(2), row.getString(3)),
                message.userId(), message.userId(), message.kind(), message.itemId());
    }

    private static void requireUsable(PushSubscription subscription) {
        try {
            URI address = URI.create(subscription.endpoint());
            String host = address.getHost().toLowerCase(Locale.ROOT);
            boolean known = SERVICES.stream().anyMatch(service -> host.equals(service) || host.endsWith("." + service));
            if (!known || !"https".equals(address.getScheme()) || address.getPort() != -1
                    || address.getUserInfo() != null || subscription.endpoint().length() > MAX_ENDPOINT
                    || WebPushCrypto.decode(subscription.auth()).length != SECRET_BYTES) {
                throw unusable();
            }
            WebPushCrypto.publicKey(WebPushCrypto.decode(subscription.p256dh()));
        } catch (GeneralSecurityException | IllegalArgumentException | NullPointerException e) {
            throw unusable();
        }
    }

    private static ApiException unusable() {
        return new ApiException(HttpStatus.BAD_REQUEST, "This browser's notification address could not be used.");
    }
}
