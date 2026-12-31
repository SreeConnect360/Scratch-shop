package com.reevibes.ai.push;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;

/** Which phones with the app belong to which customer. */
@Repository
public class AppDevices {

    private static final int DEVICES_PER_CUSTOMER = 10;

    private final JdbcTemplate jdbc;

    public AppDevices(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void save(String customerId, String token) {
        if (token == null || !token.matches("[A-Za-z0-9_:.\\-]{20,500}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "This phone's notification address could not be used.");
        }
        jdbc.update("""
                INSERT INTO private.app_devices (token, user_id) VALUES (?, ?)
                ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, created_at = now()
                """, token, customerId);
        jdbc.update("""
                DELETE FROM private.app_devices WHERE token IN (
                  SELECT token FROM private.app_devices WHERE user_id = ? ORDER BY created_at DESC OFFSET ?)
                """, customerId, DEVICES_PER_CUSTOMER);
    }

    public void forget(String customerId, String token) {
        jdbc.update("DELETE FROM private.app_devices WHERE token = ? AND user_id = ?", token, customerId);
    }

    void forget(String token) {
        jdbc.update("DELETE FROM private.app_devices WHERE token = ?", token);
    }

    public int countCustomers() {
        return jdbc.queryForObject("SELECT count(DISTINCT user_id) FROM private.app_devices", Integer.class);
    }

    /** The same people the browsers get it for. */
    List<String> receiversOf(PushMessage message) {
        return jdbc.queryForList("""
                SELECT d.token FROM private.app_devices d JOIN public.customer_accounts c ON c.id = d.user_id
                WHERE lower(coalesce(c.status, '')) <> 'suspended'
                  AND (?::text IS NULL OR d.user_id = ?)
                  AND NOT (? = 'sale' AND EXISTS (
                    SELECT 1 FROM public.shop_notifications own
                    WHERE own.kind = 'price_drop' AND own.item_id = ? AND own.user_id = d.user_id))
                """, String.class, message.userId(), message.userId(), message.kind(), message.itemId());
    }
}
