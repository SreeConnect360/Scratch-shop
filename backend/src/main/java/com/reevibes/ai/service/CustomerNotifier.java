package com.reevibes.ai.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Tells one customer something: in their bell, and through it in their browser and phone. */
@Service
public class CustomerNotifier {

    public static final String ORDER = "order";
    public static final String REVIEW = "review";
    private static final String INFO = "info";
    private static final int MAX_TITLE = 120;
    private static final int MAX_BODY = 500;

    private final JdbcTemplate jdbc;

    public CustomerNotifier(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void order(String customerId, String orderId, String title, String body) {
        send(customerId, ORDER, orderId, title, body, null);
    }

    public void wallet(String customerId, String title, String body) {
        write(customerId, INFO, null, title, body, "/account?tab=coupons", null);
    }

    public void send(String customerId, String kind, String orderId, String title, String body, String image) {
        write(customerId, kind, orderId, title, body, "/orders?order=" + orderId, image);
    }

    private void write(String customerId, String kind, String itemId, String title, String body, String link, String image) {
        String picture = image == null || image.isBlank() || image.startsWith("data:") || image.length() > 1000 ? null : image;
        // Orders of deleted accounts have nobody left to tell.
        jdbc.update("""
                INSERT INTO public.shop_notifications (kind, title, body, link, image, item_id, user_id, source)
                SELECT ?, ?, ?, ?, ?, ?, id, 'auto' FROM public.customer_accounts WHERE id = ?
                """, kind, cut(title, MAX_TITLE), cut(body, MAX_BODY), link, picture, itemId, customerId);
    }

    private static String cut(String text, int length) {
        return text.length() <= length ? text : text.substring(0, length - 1) + "…";
    }
}
