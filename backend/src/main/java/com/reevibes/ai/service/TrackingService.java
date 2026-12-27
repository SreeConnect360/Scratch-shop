package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/** Keeps parcels up to date by itself: couriers report moves to us, and this asks for the ones they forget. */
@Service
public class TrackingService {

    private static final Logger log = LoggerFactory.getLogger(TrackingService.class);
    private static final Duration FRESH_FOR = Duration.ofMinutes(2);
    private static final int MAX_REMEMBERED = 5000;

    private final OrderFulfillmentService orders;
    private final ReturnRefundService returns;
    private final SyncService sync;
    private final JdbcTemplate jdbc;
    private final Map<String, Instant> asked = new ConcurrentHashMap<>();

    public TrackingService(OrderFulfillmentService orders, ReturnRefundService returns, SyncService sync, JdbcTemplate jdbc) {
        this.orders = orders;
        this.returns = returns;
        this.sync = sync;
        this.jdbc = jdbc;
    }

    /** For a customer looking at their order. What we already know is shown when the courier does not answer. */
    public void refreshOrder(String id) {
        refresh(id, orders::sync);
    }

    public void refreshReturn(String id) {
        refresh(id, returns::sync);
    }

    @Scheduled(fixedDelayString = "${app.tracking.interval-ms:900000}", initialDelayString = "${app.tracking.interval-ms:90000}")
    public void refreshOnTheirWay() {
        List<String> parcels = jdbc.queryForList("""
                SELECT id FROM public.shop_orders
                WHERE coalesce(shiprocket_order_id, '') <> '' AND order_date > now() - interval '90 days'
                  AND status IN ('Accepted', 'Ready to Ship', 'Shipped', 'Out for Delivery', 'Returning to Store')
                ORDER BY order_date DESC LIMIT 100
                """, String.class);
        List<String> pickups = jdbc.queryForList("""
                SELECT id FROM public.return_requests
                WHERE coalesce(shiprocket_return_order_id, '') <> '' AND created_at > now() - interval '90 days'
                  AND status IN ('Return Approved', 'Pickup Scheduled', 'In Transit') LIMIT 100
                """, String.class);
        parcels.forEach(this::refreshOrder);
        pickups.forEach(this::refreshReturn);
        if (!parcels.isEmpty() || !pickups.isEmpty()) {
            sync.bumpVersion();
        }
    }

    private void refresh(String id, Consumer<String> update) {
        Instant now = Instant.now();
        Instant last = asked.get(id);
        if (last != null && last.plus(FRESH_FOR).isAfter(now)) {
            return;
        }
        if (asked.size() >= MAX_REMEMBERED) {
            asked.clear();
        }
        asked.put(id, now);
        try {
            update.accept(id);
        } catch (ApiException e) {
            log.warn("Tracking of {} stays as it was: {}", id, e.getMessage());
        }
    }
}
