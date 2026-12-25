package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Adds a message to the bell menu of a customer's account. */
@Service
public class CustomerNotifier {

    private static final Logger log = LoggerFactory.getLogger(CustomerNotifier.class);

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public CustomerNotifier(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void send(String customerId, String icon, String title, String body) {
        try {
            String message = json.writeValueAsString(List.of(Map.of(
                    "id", "n-" + UUID.randomUUID(), "icon", icon, "title", title, "body", body,
                    "time", Instant.now().toString(), "unread", true)));
            jdbc.update("""
                    UPDATE public.customer_accounts
                    SET notifications = ?::jsonb || coalesce(notifications, '[]'::jsonb), updated_at = now()
                    WHERE id = ?
                    """, message, customerId);
        } catch (JsonProcessingException e) {
            log.error("Could not write a notification for customer {}", customerId, e);
        }
    }
}
