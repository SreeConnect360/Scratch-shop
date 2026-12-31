package com.reevibes.ai;

import com.reevibes.ai.service.RazorpayClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** The server works out what a bag costs; the browser's figures are only compared with it. */
class CheckoutPriceTest extends ApiTestBase {

    private static final String REFRESH = "refresh your bag";
    private static int sequence;

    private Customer customer;
    private String shirt;
    private String coat;

    @BeforeEach
    void shop() throws Exception {
        sequence++;
        customer = signUp("price" + sequence + "@example.com");
        jdbc.update("update customer_accounts set wallet_balance = 5000 where id = ?", customer.id());
        shirt = product("shirt", "₹1,000", null, 0, "Shirts", "Ree");
        coat = product("coat", "2000", null, 25, "Coats", "Vibes");
        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_price" + sequence, true));
        when(razorpay.createOrder(any())).thenAnswer(call -> new HashMap<>(Map.of("id", "order_new")));
    }

    @Test
    void acceptsAnOrderAtTheCataloguePrice() throws Exception {
        // 2 x 1000 + 1 x (2000 less 25%)
        Response placed = pay(3500, 3500, null, line(shirt, 2), line(coat, 1));

        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        assertThat(placed.json().get("total").asDouble()).isEqualTo(3500);
        assertThat(balance(customer.id())).isEqualTo(1500);
    }

    @Test
    void recordedOriginalPriceWinsOverAPercentage() throws Exception {
        String sale = product("sale", "800", "1000", 20, "Shirts", "Ree");
        assertThat(pay(800, 800, null, line(sale, 1)).status()).isEqualTo(200);
        assertThat(pay(640, 640, null, line(sale, 1)).status()).isEqualTo(409);
    }

    @Test
    void refusesATamperedTotalAndTakesNothing() throws Exception {
        for (int total : List.of(1, 999, 1001)) {
            Response refused = pay(total, total, null, line(shirt, 1));
            assertThat(refused.status()).isEqualTo(409);
            assertThat(refused.json().get("error").asText()).contains(REFRESH, "Nothing was charged");
        }
        Map<String, Object> cash = body(1, 0, null, line(shirt, 1));
        cash.put("razorpayAmountPaid", 0);
        cash.put("paymentMethod", "Cash on Delivery");
        assertThat(post("/api/orders", customer.token(), cash).status()).isEqualTo(409);

        assertThat(balance(customer.id())).isEqualTo(5000);
        assertThat(orderCount()).isZero();
    }

    @Test
    void chargesForEveryUnitThatWouldBeSent() throws Exception {
        Map<String, Object> bulk = line(shirt, 1);
        bulk.put("sizeBreakdown", Map.of("S", 2, "M", 1));
        assertThat(pay(1000, 1000, null, bulk).status()).isEqualTo(409);

        bulk.put("qty", 3);
        assertThat(pay(3000, 3000, null, bulk).status()).isEqualTo(200);
    }

    @Test
    void storesTheCataloguesNameAndPriceForThePieces() throws Exception {
        Map<String, Object> disguised = line(shirt, 1);
        disguised.put("name", "Expensive coat");
        disguised.put("price", "₹1");

        String items = pay(1000, 1000, null, disguised).json().get("itemsJson").asText();

        assertThat(items).contains("Piece shirt", "1000").doesNotContain("Expensive coat", "₹1\"");
    }

    @Test
    void takesThePercentageCouponOff() throws Exception {
        String code = coupon("percentage", 15, "", "");
        assertThat(pay(3500, 3500, code, line(shirt, 2), line(coat, 1)).status()).isEqualTo(409);
        Response placed = pay(2975, 2975, code.toLowerCase(), line(shirt, 2), line(coat, 1));
        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        assertThat(jdbc.queryForObject("select used_count from shop_coupons where code = ?", Integer.class, code)).isEqualTo(1);
    }

    @Test
    void takesATargetedFixedCouponOffMatchingPiecesOnly() throws Exception {
        String code = coupon("fixed", 5000, "shirts", "ree");
        assertThat(pay(1500, 1500, code, line(shirt, 1), line(coat, 1)).status()).isEqualTo(200);
    }

    @Test
    void ignoresCouponsThatAreInventedOverOrOnlyCashback() throws Exception {
        String expired = coupon("percentage", 50, "", "");
        jdbc.update("update shop_coupons set expiry_date = ? where code = ?", LocalDate.now().minusDays(2).toString(), expired);
        String usedUp = coupon("percentage", 50, "", "");
        jdbc.update("update shop_coupons set usage_limit = 1, used_count = 1 where code = ?", usedUp);
        String off = coupon("percentage", 50, "", "");
        jdbc.update("update shop_coupons set active = false where code = ?", off);
        for (String code : List.of("INVENTED", expired, usedUp, off, coupon("wallet", 500, "", ""))) {
            assertThat(pay(500, 500, code, line(shirt, 1)).status()).as(code).isEqualTo(409);
        }
    }

    @Test
    void honoursACouponAppliedOnTheProductPage() throws Exception {
        Map<String, Object> discounted = line(shirt, 2);
        String once = coupon("fixed", 100, "", "");
        jdbc.update("update shop_coupons set usage_limit = 1 where code = ?", once);
        discounted.put("appliedCoupon", once);
        assertThat(pay(1800, 1800, null, discounted).status()).isEqualTo(200);
        assertThat(pay(1800, 1800, null, discounted).status()).as("its only use is gone").isEqualTo(409);

        discounted.put("appliedCoupon", "INVENTED");
        assertThat(pay(1800, 1800, null, discounted).status()).isEqualTo(409);
    }

    @Test
    void walletMustCoverTheWholePriceWhenNothingIsPaidOnline() throws Exception {
        for (double wallet : new double[]{400, 999.5}) {
            Map<String, Object> body = body(1000, wallet, null, line(shirt, 1));
            body.put("razorpayAmountPaid", 0);
            assertThat(post("/api/orders", customer.token(), body).status()).isEqualTo(400);
        }
        assertThat(balance(customer.id())).isEqualTo(5000);
    }

    @Test
    void shippingIsFreeSoAnAddedFeeIsRefused() throws Exception {
        assertThat(pay(1490, 1490, null, line(shirt, 1)).status()).isEqualTo(409);
        assertThat(pay(1000, 1000, null, line(shirt, 1)).status()).isEqualTo(200);
    }

    @Test
    void paymentIsNotStartedForAWrongAmount() throws Exception {
        Response refused = post("/api/create-order", customer.token(), payment(100, 0, line(shirt, 1)));
        assertThat(refused.status()).isEqualTo(409);
        assertThat(refused.body()).contains(REFRESH);
        assertThat(post("/api/create-order", customer.token(), payment(60_000, 400, line(shirt, 1))).status())
                .as("part wallet, part online").isEqualTo(409);
        jdbc.update("update admin_product_catalog set visibility = 'HIDDEN' where id = ?", coat);
        assertThat(post("/api/create-order", customer.token(), payment(150_000, 0, line(coat, 1))).status()).isEqualTo(409);
        verify(razorpay, never()).createOrder(any());

        Response started = post("/api/create-order", customer.token(), payment(100_000, 0, line(shirt, 1)));
        assertThat(started.status()).as(started.body()).isEqualTo(200);
        assertThat(started.json().get("order_id").asText()).isEqualTo("order_new");
        verify(razorpay).createOrder(argThat(sent -> Integer.valueOf(100_000).equals(sent.get("amount"))));
    }

    @Test
    void paidOrderIsKeptButAShortPaymentIsNotCalledPaid() throws Exception {
        Response exact = pay(1000, 400, null, line(shirt, 1));
        assertThat(exact.json().get("paymentStatus").asText()).isEqualTo("Paid");

        Response shortPaid = pay(1, 0, null, line(shirt, 1));
        assertThat(shortPaid.status()).as(shortPaid.body()).isEqualTo(200);
        assertThat(shortPaid.json().get("paymentStatus").asText()).isEqualTo("Partially Paid");
        assertThat(shortPaid.json().get("total").asDouble()).isEqualTo(1000);
        assertThat(shortPaid.json().get("razorpayAmountPaid").asDouble()).isEqualTo(1);

        Response extra = pay(1490, 0, null, line(shirt, 1));
        assertThat(extra.json().get("paymentStatus").asText()).isEqualTo("Paid");
        assertThat(extra.json().get("total").asDouble()).isEqualTo(1490);
    }

    @Test
    void paidOrderIsKeptWhenItCannotBePriced() throws Exception {
        Map<String, Object> strange = line(shirt, 1);
        strange.put("qty", "lots");
        for (Map<String, Object> item : List.of(line("deleted-piece", 1), strange)) {
            Response kept = pay(700, 0, null, item);
            assertThat(kept.status()).as(kept.body()).isEqualTo(200);
            assertThat(kept.json().get("paymentStatus").asText()).isEqualTo("Partially Paid");
            assertThat(post("/api/orders/" + kept.json().get("id").asText() + "/cancel", customer.token(), Map.of()).status())
                    .isEqualTo(200);
        }
    }

    @Test
    void refundNeverExceedsWhatWasPaid() throws Exception {
        String admin = adminToken("refunds" + sequence + "@example.com");
        jdbc.update("update customer_accounts set wallet_balance = 0 where id = ?", customer.id());
        // 600 is paid online, but the wallet no longer holds the other 400.
        String id = pay(1000, 400, null, line(shirt, 1)).json().get("id").asText();
        jdbc.update("update shop_orders set status = 'Delivered' where id = ?", id);
        String ret = post("/api/returns", customer.token(), Map.of("orderId", id, "productId", shirt, "productName", "Shirt",
                "customerName", "A", "reason", "Size", "qty", 1, "selectedSize", "M", "refundAmount", 1000)).json().get("id").asText();
        post("/api/returns/" + ret + "/accept", admin, Map.of("pickup", false));
        post("/api/returns/" + ret + "/receive", admin, null);

        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_p" + sequence, true));

        assertThat(post("/api/returns/" + ret + "/process-refund", admin, null).status()).isEqualTo(200);
        verify(razorpay).refund(any(), eq(new BigDecimal("600.00")), any(), any());
        assertThat(balance(customer.id())).isZero();
    }

    private String product(String name, String price, String original, int discount, String category, String house) {
        String id = name + "-" + sequence;
        jdbc.update("insert into admin_product_catalog (id, name, price, original_price, discount, category, house, in_stock) "
                + "values (?, ?, ?, ?, ?, ?, ?, true)", id, "Piece " + name, price, original, discount, category, house);
        return id;
    }

    private String coupon(String type, int discount, String productType, String brand) {
        String code = "C" + System.nanoTime();
        jdbc.update("insert into shop_coupons (code, discount, type, expiry_date, usage_limit, user_eligibility, active, used_count, product_type, brand) "
                + "values (?, ?, ?, 'unlimited', 100, 'All', true, 0, ?, ?)", code, discount, type, productType, brand);
        return code;
    }

    private static Map<String, Object> line(String productId, int qty) {
        return new HashMap<>(Map.of("productId", productId, "name", "Piece", "price", "₹1", "selectedSize", "M", "qty", qty));
    }

    /** What the wallet does not cover counts as paid online. */
    @SafeVarargs
    private final Response pay(double total, double wallet, String coupon, Map<String, Object>... items) throws Exception {
        return post("/api/orders", customer.token(), body(total, wallet, coupon, items));
    }

    @SafeVarargs
    private final Map<String, Object> body(double total, double wallet, String coupon, Map<String, Object>... items) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("itemsJson", json.writeValueAsString(items), "address", "Somewhere 560038",
                "total", total, "walletAmountUsed", wallet, "razorpayAmountPaid", total - wallet));
        body.put("appliedCoupon", coupon);
        body.put("razorpayOrderId", "order_x");
        body.put("razorpayPaymentId", "pay_" + System.nanoTime());
        body.put("razorpaySignature", "sig");
        return body;
    }

    private Map<String, Object> payment(int paise, int wallet, Map<String, Object> item) throws Exception {
        return Map.of("amount", paise, "currency", "INR", "walletAmountUsed", wallet, "itemsJson", json.writeValueAsString(List.of(item)));
    }

    private int orderCount() {
        return jdbc.queryForObject("select count(*) from shop_orders where user_id = ?", Integer.class, customer.id());
    }
}
