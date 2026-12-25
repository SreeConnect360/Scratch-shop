package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ShopOrderRepository;
import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** The only path that turns a customer's cart into an order. Payment is proven here, not by the caller. */
@Service
public class CheckoutService {

    private static final Logger log = LoggerFactory.getLogger(CheckoutService.class);
    private static final BigDecimal ROUNDING_TOLERANCE = BigDecimal.ONE;
    /** Shiprocket collects cash only when the method contains "COD". */
    private static final String CASH_ON_DELIVERY = "Cash on Delivery (COD)";
    private static final int MAX_UNITS_PER_ITEM = 1000;
    /** An order can be cancelled by its customer only before it starts moving. */
    private static final List<String> NOT_CANCELLABLE = List.of(
            "ship", "transit", "dispatch", "deliver", "return", "refund");

    private final ShopOrderRepository orders;
    private final RazorpayClient razorpay;
    private final WalletLedgerService wallet;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();

    public CheckoutService(ShopOrderRepository orders, RazorpayClient razorpay, WalletLedgerService wallet,
                           JdbcTemplate jdbc, ObjectMapper json) {
        this.orders = orders;
        this.razorpay = razorpay;
        this.wallet = wallet;
        this.jdbc = jdbc;
        this.json = json;
    }

    @Transactional
    public ShopOrder place(String userId, ShopOrder request, String couponCode) {
        List<Map<String, Object>> items = readItems(request.getItemsJson());
        if (items.isEmpty() || request.getAddress() == null || request.getAddress().isBlank()) {
            throw badRequest("An order needs items and a delivery address.");
        }
        BigDecimal total = amount(request.getTotal());
        BigDecimal walletPart = amount(request.getWalletAmountUsed());
        BigDecimal onlinePart = amount(request.getRazorpayAmountPaid());
        boolean cashOnDelivery = isCashOnDelivery(request.getPaymentMethod())
                && walletPart.signum() == 0 && onlinePart.signum() == 0;
        if (total.signum() <= 0 || !cashOnDelivery && total.subtract(walletPart).subtract(onlinePart).abs()
                .compareTo(ROUNDING_TOLERANCE) > 0) {
            throw badRequest("The payment amounts do not add up to the order total.");
        }
        if (onlinePart.signum() > 0) {
            ShopOrder existing = findByPayment(request.getRazorpayPaymentId());
            if (existing != null) {
                return sameCustomer(existing, userId);
            }
            razorpay.requirePaid(request.getRazorpayOrderId(), request.getRazorpayPaymentId(),
                    request.getRazorpaySignature(), onlinePart);
        }

        ShopOrder order = trustedCopy(userId, request, total, walletPart, onlinePart);
        if (cashOnDelivery) {
            order.setPaymentMethod(CASH_ON_DELIVERY);
            order.setPaymentStatus("Pending");
        }
        if (walletPart.signum() > 0 && !wallet.debit(userId, walletPart)) {
            if (onlinePart.signum() == 0) {
                throw new ApiException(HttpStatus.CONFLICT, "Your wallet balance is too low for this order.");
            }
            // The online part is already paid, so keep the order for the store to resolve.
            order.setWalletAmountUsed(BigDecimal.ZERO);
            order.setPaymentStatus("Partially Paid");
        }
        changeStock(items, -1);
        countCouponUse(couponCode);
        return orders.save(order);
    }

    /** Cancels once: a repeated call never refunds or restocks twice. */
    @Transactional
    public ShopOrder cancel(ShopOrder order, boolean byAdmin) {
        lock(order.getId());
        String status = currentStatus(order.getId()).toLowerCase(Locale.ROOT);
        if (status.contains("cancel")) {
            return order;
        }
        if (!byAdmin && NOT_CANCELLABLE.stream().anyMatch(status::contains)) {
            throw new ApiException(HttpStatus.CONFLICT, "This order can no longer be cancelled.");
        }
        BigDecimal refund = walletShare(order);
        if (refund.signum() > 0 && !String.valueOf(order.getPaymentStatus()).toLowerCase(Locale.ROOT).contains("refunded")) {
            wallet.credit(order.getUserId(), refund);
            boolean onlinePartRemains = amount(order.getRazorpayAmountPaid()).signum() > 0;
            order.setPaymentStatus(onlinePartRemains ? "Partially Refunded" : "Refunded");
        }
        changeStock(readItems(order.getItemsJson()), 1);
        return order;
    }

    /** Puts returned goods back on sale. */
    public void restock(String productId, String size, int units) {
        changeStock(List.of(Map.of("productId", productId, "selectedSize", size == null ? "" : size, "qty", units)), 1);
    }

    private static boolean isCashOnDelivery(String paymentMethod) {
        String method = paymentMethod == null ? "" : paymentMethod.toLowerCase(Locale.ROOT);
        return method.contains("cash on delivery") || method.equals("cod");
    }

    static BigDecimal walletShare(ShopOrder order) {
        BigDecimal used = amount(order.getWalletAmountUsed());
        if (used.signum() > 0) {
            return used;
        }
        // Older wallet orders did not record the amount taken from the wallet.
        return "ReeVibes Wallet".equalsIgnoreCase(order.getPaymentMethod())
                ? amount(order.getTotal()) : BigDecimal.ZERO;
    }

    static Map<String, Integer> unitsBySize(Map<String, Object> item) {
        Map<String, Integer> units = new LinkedHashMap<>();
        if (item.get("sizeBreakdown") instanceof Map<?, ?> breakdown && !breakdown.isEmpty()) {
            breakdown.forEach((size, count) -> units.put(String.valueOf(size), units(count)));
        } else {
            Object size = item.get("selectedSize");
            units.put(size == null || size.toString().isBlank() ? "M" : size.toString(), units(item.get("qty")));
        }
        return units;
    }

    private static int units(Object value) {
        try {
            int units = new BigDecimal(String.valueOf(value)).intValueExact();
            if (units >= 1 && units <= MAX_UNITS_PER_ITEM) {
                return units;
            }
        } catch (ArithmeticException | NumberFormatException e) {
            log.debug("Rejected item quantity {}", value);
        }
        throw badRequest("An item has an invalid quantity.");
    }

    private ShopOrder trustedCopy(String userId, ShopOrder request, BigDecimal total,
                                  BigDecimal walletPart, BigDecimal onlinePart) {
        ShopOrder order = new ShopOrder();
        order.setId(newOrderId());
        order.setUserId(userId);
        order.setOrderDate(LocalDateTime.now());
        order.setTransactionDate(LocalDateTime.now());
        order.setItemsJson(request.getItemsJson());
        order.setAddress(request.getAddress());
        order.setTotal(total);
        order.setWalletAmountUsed(walletPart);
        order.setRazorpayAmountPaid(onlinePart);
        order.setStatus("Processing");
        order.setPaymentStatus("Paid");
        order.setCurrency("INR");
        if (onlinePart.signum() > 0) {
            order.setRazorpayOrderId(request.getRazorpayOrderId());
            order.setRazorpayPaymentId(request.getRazorpayPaymentId());
            order.setRazorpaySignature(request.getRazorpaySignature());
            order.setPaymentMethod(walletPart.signum() > 0 ? "Wallet + Razorpay" : "Razorpay Gateway");
        } else {
            order.setPaymentMethod("ReeVibes Wallet");
        }
        return order;
    }

    private String newOrderId() {
        for (int attempt = 0; attempt < 20; attempt++) {
            String id = "ORD-" + (100_000 + random.nextInt(900_000));
            if (!orders.existsById(id)) {
                return id;
            }
        }
        throw new IllegalStateException("Could not allocate an order id");
    }

    private ShopOrder findByPayment(String paymentId) {
        if (paymentId == null || paymentId.isBlank()) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment is required to place this order.");
        }
        // Serialises two requests that carry the same payment.
        jdbc.query("SELECT pg_advisory_xact_lock(hashtext(?))", rs -> { }, paymentId);
        return jdbc.queryForList("SELECT id FROM public.shop_orders WHERE razorpay_payment_id = ? LIMIT 1",
                        String.class, paymentId).stream()
                .findFirst().flatMap(orders::findById).orElse(null);
    }

    private static ShopOrder sameCustomer(ShopOrder existing, String userId) {
        if (!userId.equals(existing.getUserId())) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment could not be verified.");
        }
        return existing;
    }

    private void lock(String orderId) {
        jdbc.queryForList("SELECT id FROM public.shop_orders WHERE id = ? FOR UPDATE", orderId);
    }

    private String currentStatus(String orderId) {
        return jdbc.queryForObject("SELECT status FROM public.shop_orders WHERE id = ?", String.class, orderId);
    }

    private void changeStock(List<Map<String, Object>> items, int direction) {
        for (Map<String, Object> item : items) {
            String productId = String.valueOf(item.get("productId"));
            Map<String, Integer> change = unitsBySize(item);
            jdbc.query("""
                    SELECT stock_per_size_json, stock_quantity FROM public.admin_product_catalog
                    WHERE id = ? FOR UPDATE
                    """, rs -> {
                saveStock(productId, rs.getString(1), rs.getInt(2), change, direction);
            }, productId);
            int units = change.values().stream().mapToInt(Integer::intValue).sum() * direction;
            jdbc.update("UPDATE public.vendor_products SET stock_quantity = greatest(0, coalesce(stock_quantity, 0) + ?) WHERE id = ?",
                    units, productId);
        }
    }

    private void saveStock(String productId, String stockJson, int quantity,
                           Map<String, Integer> change, int direction) {
        Map<String, Integer> before = readStock(productId, stockJson);
        Map<String, Integer> after = new LinkedHashMap<>(before);
        change.forEach((size, units) ->
                after.computeIfPresent(size, (s, current) -> Math.max(0, current + units * direction)));
        int newQuantity = before.isEmpty()
                ? Math.max(0, quantity + direction * change.values().stream().mapToInt(Integer::intValue).sum())
                : after.values().stream().mapToInt(Integer::intValue).sum();
        jdbc.update("""
                UPDATE public.admin_product_catalog
                SET stock_per_size_json = ?, stock_quantity = ?, in_stock = ?, updated_at = now() WHERE id = ?
                """, before.isEmpty() ? stockJson : write(after), newQuantity, newQuantity > 0, productId);
    }

    private Map<String, Integer> readStock(String productId, String stockJson) {
        if (stockJson == null || stockJson.isBlank()) {
            return Map.of();
        }
        try {
            return json.readValue(stockJson, new TypeReference<LinkedHashMap<String, Integer>>() { });
        } catch (JsonProcessingException e) {
            log.warn("Product {} has unreadable size stock; only its total was changed", productId);
            return Map.of();
        }
    }

    private void countCouponUse(String couponCode) {
        if (couponCode != null && !couponCode.isBlank()) {
            jdbc.update("""
                    UPDATE public.shop_coupons SET used_count = coalesce(used_count, 0) + 1, updated_at = now()
                    WHERE upper(code) = upper(?)
                    """, couponCode.trim());
        }
    }

    List<Map<String, Object>> readItems(String itemsJson) {
        if (itemsJson == null || itemsJson.isBlank()) {
            return List.of();
        }
        try {
            return json.readValue(itemsJson, new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw badRequest("The order items could not be read.");
        }
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not write stock", e);
        }
    }

    private static BigDecimal amount(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value.signum() < 0) {
            throw badRequest("Amounts cannot be negative.");
        }
        return value;
    }

    private static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
