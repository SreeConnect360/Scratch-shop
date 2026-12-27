package com.reevibes.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.AttemptLimiter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/** The day a parcel from the warehouse should reach a pincode, as the courier itself expects it. */
@Service
public class DeliveryEstimates {

    /** No date means that no courier delivers to this pincode. */
    public record Estimate(String pincode, boolean available, LocalDate date) {
    }

    private record Kept(Estimate estimate, Instant until) {
    }

    private static final Logger log = LoggerFactory.getLogger(DeliveryEstimates.class);
    private static final Duration KEEP = Duration.ofHours(3);
    private static final int MAX_KEPT = 5000;
    private static final int LOOKUPS = 300;
    private static final Duration LOOKUP_WINDOW = Duration.ofMinutes(10);

    private final ShiprocketService shiprocket;
    private final AttemptLimiter limiter;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Map<String, Kept> kept = new ConcurrentHashMap<>();

    public DeliveryEstimates(ShiprocketService shiprocket, AttemptLimiter limiter, JdbcTemplate jdbc, ObjectMapper json) {
        this.shiprocket = shiprocket;
        this.limiter = limiter;
        this.jdbc = jdbc;
        this.json = json;
    }

    public Estimate forPincode(String pincode) {
        if (pincode == null || !pincode.matches("[1-9]\\d{5}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a 6-digit pincode.");
        }
        LocalDate today = LocalDate.now(CourierDates.INDIA);
        Kept known = kept.get(pincode);
        // Dates found yesterday are a day too early.
        if (known != null && Instant.now().isBefore(known.until())
                && known.until().minus(KEEP).atZone(CourierDates.INDIA).toLocalDate().equals(today)) {
            return known.estimate();
        }
        limiter.check("delivery-lookups", LOOKUPS, LOOKUP_WINDOW);
        Estimate found = ask(pincode, today);
        if (kept.size() >= MAX_KEPT) {
            kept.clear();
        }
        kept.put(pincode, new Kept(found, Instant.now().plus(KEEP)));
        return found;
    }

    private Estimate ask(String pincode, LocalDate today) {
        Optional<ShiprocketService.Delivery> delivery;
        try {
            delivery = shiprocket.deliveryTo(pincode);
        } catch (ApiException e) {
            log.warn("No delivery date for a pincode: {}", e.getMessage());
            throw unknown();
        }
        if (delivery.isEmpty()) {
            return new Estimate(pincode, false, null);
        }
        Integer days = delivery.get().days();
        LocalDate date = CourierDates.day(delivery.get().arrival())
                .or(() -> Optional.ofNullable(days).map(today::plusDays))
                .filter(day -> !day.isBefore(today)).orElseThrow(DeliveryEstimates::unknown);
        return new Estimate(pincode, true, date);
    }

    /** Notes the expected day on a new order without making the customer wait. The courier's own date replaces it later. */
    public void noteOn(ShopOrder order) {
        CompletableFuture.runAsync(() -> {
            try {
                String pincode = DeliveryAddress.parse(order.getAddress(), json).pincode();
                Estimate estimate = pincode.isEmpty() ? null : forPincode(pincode);
                if (estimate != null && estimate.date() != null) {
                    jdbc.update("UPDATE public.shop_orders SET estimated_delivery_date = ? WHERE id = ? AND estimated_delivery_date IS NULL",
                            estimate.date().toString(), order.getId());
                }
            } catch (RuntimeException e) {
                log.warn("Order {} has no delivery date yet: {}", order.getId(), e.getMessage());
            }
        });
    }

    private static ApiException unknown() {
        return new ApiException(HttpStatus.FAILED_DEPENDENCY, "We could not check the delivery date right now. Please try again in a minute.");
    }
}
