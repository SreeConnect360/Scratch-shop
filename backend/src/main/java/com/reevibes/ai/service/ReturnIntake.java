package com.reevibes.ai.service;

import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ReturnRequestRepository;
import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Checks a customer's return request against the order, so the refund never depends on what the browser says. */
@Service
public class ReturnIntake {

    private static final int RETURN_DAYS = 7;

    private final ReturnRequestRepository returns;
    private final CheckoutService checkout;
    private final CustomerPhotos photos;
    private final JdbcTemplate jdbc;

    public ReturnIntake(ReturnRequestRepository returns, CheckoutService checkout, CustomerPhotos photos, JdbcTemplate jdbc) {
        this.returns = returns;
        this.checkout = checkout;
        this.photos = photos;
        this.jdbc = jdbc;
    }

    @Transactional
    public ReturnRequest open(ShopOrder order, ReturnRequest wanted, List<?> pictures) {
        if (!ShipmentStatus.DELIVERED.equalsIgnoreCase(order.getStatus())) {
            throw conflict("An order can be returned after it is delivered.");
        }
        if (order.getDeliveryDate() != null && order.getDeliveryDate().isBefore(LocalDateTime.now().minusDays(RETURN_DAYS))) {
            throw conflict("The " + RETURN_DAYS + " days for returning this order are over.");
        }
        // Two quick taps wait for each other, so one piece is never returned twice.
        jdbc.queryForList("SELECT id FROM public.shop_orders WHERE id = ? FOR UPDATE", order.getId());
        List<Map<String, Object>> items = checkout.readItems(order.getItemsJson());
        Map<String, Object> item = items.stream()
                .filter(bought -> String.valueOf(bought.get("productId")).equals(wanted.getProductId())
                        && (wanted.getSelectedSize() == null || CheckoutService.unitsBySize(bought).containsKey(wanted.getSelectedSize())))
                .findFirst().orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "This piece is not in the order."));
        int bought = CheckoutService.unitsBySize(item).values().stream().mapToInt(Integer::intValue).sum();
        int units = wanted.getQty() == null ? 1 : wanted.getQty();
        int alreadyBack = returns.findByOrderId(order.getId()).stream()
                .filter(other -> wanted.getProductId().equals(other.getProductId()) && !ShipmentStatus.REJECTED.equals(other.getStatus())
                        && (wanted.getSelectedSize() == null || wanted.getSelectedSize().equals(other.getSelectedSize())))
                .mapToInt(other -> other.getQty() == null ? 1 : other.getQty()).sum();
        if (units < 1 || units + alreadyBack > bought) {
            throw conflict(alreadyBack > 0 ? "You already asked to return this piece." : "Choose between 1 and " + bought + " pieces.");
        }
        if (wanted.getReason() == null || wanted.getReason().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tell us why you are returning it.");
        }

        // Copy only what a customer decides; refund and courier details are set by the store.
        ReturnRequest created = new ReturnRequest();
        created.setId("RET-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        created.setOrderId(order.getId());
        created.setCustomerId(order.getUserId());
        created.setCustomerName(wanted.getCustomerName());
        created.setProductId(wanted.getProductId());
        created.setProductName(String.valueOf(item.getOrDefault("name", wanted.getProductName())));
        created.setReason(wanted.getReason().trim());
        created.setComment(wanted.getComment());
        created.setImages(String.join(",", photos.save(order.getUserId(), pictures)));
        created.setVideos("");
        created.setSelectedSize(wanted.getSelectedSize());
        created.setQty(units);
        created.setRefundMethod(wanted.getRefundMethod());
        BigDecimal worth = worthOf(order, items, item, units);
        BigDecimal asked = wanted.getRefundAmount();
        created.setRefundAmount(asked == null || asked.signum() <= 0 ? worth : asked.min(worth));
        created.setStatus(ShipmentStatus.RETURN_REQUESTED);
        return returns.save(created);
    }

    /** What was really paid for these pieces: a coupon on the whole bag lowers each piece by the same share. */
    static BigDecimal worthOf(ShopOrder order, List<Map<String, Object>> items, Map<String, Object> item, int units) {
        BigDecimal all = items.stream().map(other -> ShiprocketPayloads.price(other.get("price"))
                        .multiply(BigDecimal.valueOf(CheckoutService.unitsBySize(other).values().stream().mapToInt(Integer::intValue).sum())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal paid = ReturnRefundService.paidFor(order);
        BigDecimal listed = ShiprocketPayloads.price(item.get("price")).multiply(BigDecimal.valueOf(units));
        if (all.signum() <= 0) {
            return paid;
        }
        return listed.multiply(paid).divide(all, 2, RoundingMode.HALF_UP).min(paid);
    }

    private static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }
}
