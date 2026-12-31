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
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** The only path that turns a customer's cart into an order. Payment is proven here, not by the caller. */
@Service
public class CheckoutService {

    private static final Logger log = LoggerFactory.getLogger(CheckoutService.class);
    private static final BigDecimal ONE_PAISA = new BigDecimal("0.01");
    private static final String PARTIALLY_PAID = "Partially Paid";
    /** Shiprocket collects cash only when the method contains "COD". */
    private static final String CASH_ON_DELIVERY = "Cash on Delivery (COD)";
    private static final int MAX_UNITS_PER_ITEM = 1000;
    /** An order can be cancelled by its customer only before it starts moving. */
    private static final List<String> NOT_CANCELLABLE = List.of(
            "ship", "transit", "dispatch", "deliver", "return", "refund");

    private final ShopOrderRepository orders;
    private final RazorpayClient razorpay;
    private final WalletLedgerService wallet;
    private final OrderPricing pricing;
    private final WalletTopUps topUps;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();

    public CheckoutService(ShopOrderRepository orders, RazorpayClient razorpay, WalletLedgerService wallet,
                           OrderPricing pricing, WalletTopUps topUps, JdbcTemplate jdbc, ObjectMapper json) {
        this.orders = orders;
        this.razorpay = razorpay;
        this.wallet = wallet;
        this.pricing = pricing;
        this.topUps = topUps;
        this.jdbc = jdbc;
        this.json = json;
    }

    @Transactional
    public ShopOrder place(String userId, ShopOrder request, String couponCode) {
        return place(userId, request, couponCode, null);
    }

    /** The delivery fields come from the browser or the app; older ones send only the address as one line. */
    @Transactional
    public ShopOrder place(String userId, ShopOrder request, String couponCode, Object deliverTo) {
        List<Map<String, Object>> items = readItems(request.getItemsJson());
        if (items.isEmpty() || request.getAddress() == null || request.getAddress().isBlank()) {
            throw badRequest("An order needs items and a delivery address.");
        }
        BigDecimal walletPart = amount(request.getWalletAmountUsed());
        BigDecimal onlinePart = amount(request.getRazorpayAmountPaid());
        boolean cashOnDelivery = isCashOnDelivery(request.getPaymentMethod())
                && walletPart.signum() == 0 && onlinePart.signum() == 0;
        OrderPricing.Quote quote;
        String paidWith = null;
        if (onlinePart.signum() > 0) {
            ShopOrder existing = findByPayment(request.getRazorpayPaymentId());
            if (existing != null) {
                return sameCustomer(existing, userId);
            }
            if (topUps.isTopUp(request.getRazorpayOrderId())) {
                throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "This payment was already added to your wallet.");
            }
            paidWith = razorpay.requirePaid(request.getRazorpayOrderId(), request.getRazorpayPaymentId(),
                    request.getRazorpaySignature(), onlinePart);
            quote = quotePaid(items, couponCode, walletPart.add(onlinePart));
        } else {
            quote = quoteForSale(items, couponCode);
            requireSame(quote.total(), amount(request.getTotal()));
            if (cashOnDelivery) {
                items.forEach(this::requireCashOnDelivery);
            } else if (!isSame(quote.total(), walletPart)) {
                throw badRequest("The payment amounts do not add up to the order total.");
            }
        }

        ShopOrder order = trustedCopy(userId, request, quote, walletPart, onlinePart);
        order.setPaymentDetail(paidWith);
        DeliveryAddress address = DeliveryAddress.fromFields(deliverTo);
        order.setShipToJson(address == null ? null : write(address));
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
            order.setPaymentStatus(PARTIALLY_PAID);
        }
        takeOfferPlaces(quote.items(), onlinePart.signum() > 0);
        changeStock(items, -1);
        quote.usedCoupons().forEach(this::countCouponUse);
        return orders.save(order);
    }

    /** Rupees to pay online for this bag. Fails before any money moves when the browser expects another amount. */
    public BigDecimal onlineAmountDue(String itemsJson, String couponCode,
                                      BigDecimal walletAmount, BigDecimal expected) {
        List<Map<String, Object>> items = readItems(itemsJson);
        if (items.isEmpty()) {
            throw badRequest("Your bag is empty.");
        }
        if (amount(walletAmount).signum() > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Pay the whole order online, or add money to your wallet and pay "
                    + "with the wallet. Please refresh the page. Nothing was charged.");
        }
        BigDecimal due = quoteForSale(items, couponCode).total();
        requireSame(due, expected);
        return due;
    }

    private OrderPricing.Quote quoteForSale(List<Map<String, Object>> items, String couponCode) {
        items.forEach(this::requireOnSale);
        OrderPricing.Quote quote = pricing.price(items, couponCode);
        if (quote.total().signum() <= 0) {
            throw badRequest("This order has nothing to pay.");
        }
        return quote;
    }

    /**
     * Money already taken online is never turned away. An order that costs more than was paid, or that cannot be
     * priced, is kept as partially paid for the store to resolve.
     */
    private OrderPricing.Quote quotePaid(List<Map<String, Object>> items, String couponCode, BigDecimal paid) {
        try {
            OrderPricing.Quote quote = pricing.price(items, couponCode);
            if (quote.total().compareTo(paid) > 0) {
                OrderPricing.Quote agreed = pricing.priceWithFullOffers(items, couponCode);
                quote = isSame(agreed.total(), paid) ? agreed : quote;
            }
            return new OrderPricing.Quote(quote.total().max(paid), quote.items(), quote.usedCoupons());
        } catch (ApiException e) {
            log.warn("A paid order could not be priced: {}", e.getMessage());
            return new OrderPricing.Quote(paid, null, Set.of());
        }
    }

    private static void requireSame(BigDecimal price, BigDecimal expected) {
        if (!isSame(price, expected)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "The total of your bag has changed. Please refresh your bag and try again. Nothing was charged.");
        }
    }

    private static boolean isSame(BigDecimal one, BigDecimal other) {
        return one.subtract(other).abs().compareTo(ONE_PAISA) < 0;
    }

    /** Takes the pieces back once, however often it is called. {@link OrderRefunds} sends the money. */
    @Transactional
    public ShopOrder cancel(ShopOrder order, boolean byAdmin) {
        lock(order.getId());
        String status = currentStatus(order.getId()).toLowerCase(Locale.ROOT);
        // "Shipment Cancelled" is not the end of an order: its money and pieces still have to go back.
        if (status.equals("cancelled")) {
            return order;
        }
        if (!byAdmin && NOT_CANCELLABLE.stream().anyMatch(status::contains)) {
            throw new ApiException(HttpStatus.CONFLICT, "This order can no longer be cancelled.");
        }
        List<Map<String, Object>> items = readItems(order.getItemsJson());
        giveOfferPlacesBack(items);
        changeStock(items, 1);
        return order;
    }

    /** Puts returned goods back on sale. */
    public void restock(String productId, String size, int units) {
        changeStock(List.of(Map.of("productId", productId, "selectedSize", size == null ? "" : size, "qty", units)), 1);
    }

    /** A piece can be hidden or deleted while it waits in a bag. */
    private void requireOnSale(Map<String, Object> item) {
        Boolean onSale = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM public.admin_product_catalog
                WHERE id = ? AND upper(coalesce(nullif(status, ''), 'PUBLISHED')) = 'PUBLISHED'
                AND upper(coalesce(visibility, '')) <> 'HIDDEN' AND coalesce(in_stock, true))
                """, Boolean.class, String.valueOf(item.get("productId")));
        if (!Boolean.TRUE.equals(onSale)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    item.getOrDefault("name", "A piece in your bag") + " is not available right now. Nothing was charged.");
        }
    }

    private void requireCashOnDelivery(Map<String, Object> item) {
        Boolean isAllowed = jdbc.queryForObject("SELECT coalesce(bool_or(cod_enabled), false) FROM public.admin_product_catalog WHERE id = ?",
                Boolean.class, String.valueOf(item.get("productId")));
        if (!Boolean.TRUE.equals(isAllowed)) {
            throw new ApiException(HttpStatus.CONFLICT, item.getOrDefault("name", "A piece in your bag")
                    + " cannot be paid in cash on delivery. Choose another way to pay.");
        }
    }

    /** One order takes one place in the offer of each piece. Only money that was already paid may go over the limit. */
    private void takeOfferPlaces(List<Map<String, Object>> items, boolean isPaidOnline) {
        List<Map<String, Object>> offered = withOffer(items);
        if (offered.isEmpty()) {
            return;
        }
        lockProducts(items);
        for (Map<String, Object> item : offered) {
            int taken = jdbc.update("""
                    UPDATE public.admin_product_catalog SET offer_used = offer_used + 1
                    WHERE id = ? AND offer_id = ? AND (offer_used < offer_limit OR ?)
                    """, String.valueOf(item.get("productId")), item.get(OrderPricing.OFFER_KEY), isPaidOnline);
            if (taken == 0 && !isPaidOnline) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "The offer on " + item.get("name") + " has just ended. Please refresh your bag and try again. Nothing was charged.");
            }
        }
    }

    private void giveOfferPlacesBack(List<Map<String, Object>> items) {
        List<Map<String, Object>> offered = withOffer(items);
        if (offered.isEmpty()) {
            return;
        }
        lockProducts(items);
        offered.forEach(item -> jdbc.update("""
                UPDATE public.admin_product_catalog SET offer_used = greatest(0, offer_used - 1) WHERE id = ? AND offer_id = ?
                """, String.valueOf(item.get("productId")), item.get(OrderPricing.OFFER_KEY)));
    }

    /** The same piece in two sizes is two lines but one place. */
    private static List<Map<String, Object>> withOffer(List<Map<String, Object>> items) {
        Map<String, Map<String, Object>> byProduct = new LinkedHashMap<>();
        if (items != null) {
            items.stream().filter(item -> item.get(OrderPricing.OFFER_KEY) != null)
                    .forEach(item -> byProduct.putIfAbsent(String.valueOf(item.get("productId")), item));
        }
        return List.copyOf(byProduct.values());
    }

    /** All at once and always in the same order, so two orders for the same pieces cannot block each other. */
    private void lockProducts(List<Map<String, Object>> items) {
        items.stream().map(item -> String.valueOf(item.get("productId"))).distinct().sorted().forEach(id ->
                jdbc.queryForList("SELECT id FROM public.admin_product_catalog WHERE id = ? FOR UPDATE", id));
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

    private ShopOrder trustedCopy(String userId, ShopOrder request, OrderPricing.Quote quote,
                                  BigDecimal walletPart, BigDecimal onlinePart) {
        ShopOrder order = new ShopOrder();
        order.setId(newOrderId());
        order.setUserId(userId);
        order.setOrderDate(LocalDateTime.now());
        order.setTransactionDate(LocalDateTime.now());
        boolean isPriced = quote.items() != null;
        order.setItemsJson(isPriced ? write(quote.items()) : request.getItemsJson());
        order.setAddress(request.getAddress());
        order.setTotal(quote.total());
        order.setWalletAmountUsed(walletPart);
        order.setRazorpayAmountPaid(onlinePart);
        order.setStatus("Processing");
        boolean isCovered = isPriced && quote.total().subtract(walletPart).subtract(onlinePart).compareTo(ONE_PAISA) < 0;
        order.setPaymentStatus(isCovered ? "Paid" : PARTIALLY_PAID);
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
        // Always in the same order, so two orders for the same pieces cannot block each other.
        List<Map<String, Object>> sorted = items.stream()
                .sorted(Comparator.comparing(item -> String.valueOf(item.get("productId")))).toList();
        for (Map<String, Object> item : sorted) {
            String productId = String.valueOf(item.get("productId"));
            Map<String, Integer> change;
            try {
                change = unitsBySize(item);
            } catch (ApiException e) {
                // Only an order that was paid before it could be checked gets this far.
                log.warn("Stock of product {} was not changed: {}", productId, e.getMessage());
                continue;
            }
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
        jdbc.update("""
                UPDATE public.shop_coupons SET used_count = coalesce(used_count, 0) + 1, updated_at = now()
                WHERE upper(code) = ?
                """, couponCode);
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
            throw new IllegalStateException("Could not write order details", e);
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
