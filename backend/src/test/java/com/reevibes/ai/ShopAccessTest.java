package com.reevibes.ai;

import com.reevibes.ai.security.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;

class ShopAccessTest extends ApiTestBase {

    private static final String ITEMS = "[{\"productId\":\"%s\",\"selectedSize\":\"M\",\"qty\":2}]";

    @Test
    void privateEndpointsRejectStrangersAndCustomers() throws Exception {
        String token = signUp("plain@example.com").token();
        List<String> adminOnly = List.of("/api/vendors", "/api/overview/metrics", "/api/webhooks/razorpay/events",
                "/api/razorpay/orders", "/api/ai/analytics");
        for (String path : adminOnly) {
            assertThat(get(path, null).status()).as(path).isEqualTo(401);
            assertThat(get(path, token).status()).as(path).isEqualTo(403);
        }
        for (String path : List.of("/api/customers", "/api/orders", "/api/returns")) {
            assertThat(get(path, null).status()).as(path).isEqualTo(401);
        }
        assertThat(call(HttpMethod.DELETE, "/api/vendors/products/clear-all", token, null).status()).isEqualTo(403);
    }

    @Test
    void storefrontReadsStayPublic() throws Exception {
        for (String path : List.of("/health", "/api/sync/version", "/api/buckets", "/api/coupons", "/api/reviews",
                "/api/vendors/products", "/api/homepage-layout")) {
            assertThat(get(path, null).status()).as(path).isEqualTo(200);
        }
    }

    @Test
    void customersSeeAndEditOnlyThemselves() throws Exception {
        Customer a = signUp("a@example.com");
        Customer b = signUp("b@example.com");

        assertThat(get("/api/customers", a.token()).json()).hasSize(1);
        assertThat(call(HttpMethod.PUT, "/api/customers/" + b.id(), a.token(), Map.of("phone", "1")).status())
                .isEqualTo(404);
        Response own = call(HttpMethod.PUT, "/api/customers/" + a.id(), a.token(),
                Map.of("phone", "123", "walletBalance", 99999, "roles", "Admin", "status", "VIP"));
        assertThat(own.json().get("phone").asText()).isEqualTo("123");
        assertThat(own.json().get("roles").asText()).isEqualTo("General");
        assertThat(own.json().path("walletBalance").asDouble()).isZero();
    }

    @Test
    void aSavedPhoneReachesTheRowTheShopAndAdminRead() throws Exception {
        Customer a = signUp("phone@example.com");

        call(HttpMethod.PUT, "/api/customers/" + a.id(), a.token(), Map.of("phone", "+91 9876543210", "country", "India"));
        call(HttpMethod.PUT, "/api/customers/" + a.id(), a.token(), Map.of("firstName", "New"));

        Map<String, Object> row = jdbc.queryForMap("select * from customer_accounts where id = ?", a.id());
        assertThat(row).containsEntry("phone", "+91 9876543210").containsEntry("country", "India")
                .containsEntry("first_name", "New").containsEntry("last_name", "Person");
    }

    @Test
    void customersCanDeleteOnlyTheirOwnAccount() throws Exception {
        Customer a = signUp("leaving@example.com");
        Customer b = signUp("staying@example.com");

        assertThat(call(HttpMethod.DELETE, "/api/customers/" + b.id(), a.token(), null).status()).isEqualTo(404);
        assertThat(call(HttpMethod.DELETE, "/api/customers/" + a.id(), a.token(), null).status()).isEqualTo(200);

        assertThat(get("/api/auth/me", a.token()).status()).isEqualTo(401);
        assertThat(jdbc.queryForObject("""
                select (select count(*) from users where email = 'leaving@example.com')
                     + (select count(*) from customer_accounts where email = 'leaving@example.com')
                """, Integer.class)).isZero();
        assertThat(get("/api/auth/me", b.token()).status()).isEqualTo(200);
    }

    @Test
    void cashOnDeliveryIsRecordedAsUnpaid() throws Exception {
        Customer customer = signUp("cod@example.com");
        product("p-cod", 5);
        jdbc.update("update admin_product_catalog set cod_enabled = true where id = 'p-cod'");
        Map<String, Object> body = new HashMap<>(order("p-cod", 400, 0, null));
        body.put("razorpayAmountPaid", 0);
        body.put("paymentMethod", "Cash on Delivery");
        body.put("paymentStatus", "Paid");

        Response placed = post("/api/orders", customer.token(), body);

        assertThat(placed.status()).isEqualTo(200);
        assertThat(placed.json().get("paymentStatus").asText()).isEqualTo("Pending");
        assertThat(placed.json().get("paymentMethod").asText()).contains("COD");
    }

    @Test
    void adminsReachAdminEndpoints() throws Exception {
        String admin = adminToken("boss@example.com");

        assertThat(get("/api/vendors", admin).status()).isEqualTo(200);
        assertThat(get("/api/orders", admin).status()).isEqualTo(200);
    }

    @Test
    void unpaidOrderIsRefused() throws Exception {
        Customer customer = signUp("unpaid@example.com");
        doThrow(new ApiException(HttpStatus.PAYMENT_REQUIRED, "no")).when(razorpay)
                .requirePaid(any(), eq("pay_fake"), any(), any());

        assertThat(post("/api/orders", customer.token(), order("p0", 500, 0, null)).status()).isEqualTo(402);
        assertThat(post("/api/orders", customer.token(), order("p0", 500, 0, "pay_fake")).status()).isEqualTo(402);
        assertThat(get("/api/orders", customer.token()).json()).isEmpty();
    }

    @Test
    void walletOrderTakesMoneyAndStockThenCancelReturnsThemOnce() throws Exception {
        Customer customer = signUp("wallet@example.com");
        product("p1", 10);
        jdbc.update("update customer_accounts set wallet_balance = 1000 where id = ?", customer.id());

        Response placed = post("/api/orders", customer.token(), order("p1", 400, 400, null));
        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        assertThat(balance(customer.id())).isEqualTo(600);
        assertThat(stock("p1")).isEqualTo(8);

        String cancel = "/api/orders/" + placed.json().get("id").asText() + "/cancel";
        assertThat(post(cancel, customer.token(), Map.of("reason", "x")).status()).isEqualTo(200);
        assertThat(post(cancel, customer.token(), Map.of("reason", "x")).status()).isEqualTo(200);
        assertThat(balance(customer.id())).isEqualTo(1000);
        assertThat(stock("p1")).isEqualTo(10);
    }

    @Test
    void walletCannotGoBelowZero() throws Exception {
        Customer customer = signUp("poor@example.com");

        assertThat(post("/api/orders", customer.token(), order("p2", 400, 400, null)).status()).isEqualTo(409);
        assertThat(post("/api/orders", customer.token(), order("p2", 400, -50, null)).status()).isEqualTo(400);
    }

    @Test
    void onePaymentMakesOneOrder() throws Exception {
        Customer customer = signUp("twice@example.com");
        Customer other = signUp("thief@example.com");
        product("p3", 10);

        String first = post("/api/orders", customer.token(), order("p3", 500, 0, "pay_1")).json().get("id").asText();
        String second = post("/api/orders", customer.token(), order("p3", 500, 0, "pay_1")).json().get("id").asText();

        assertThat(second).isEqualTo(first);
        assertThat(stock("p3")).isEqualTo(8);
        assertThat(post("/api/orders", other.token(), order("p3", 500, 0, "pay_1")).status()).isEqualTo(402);
        assertThat(post("/api/orders/" + first + "/cancel", other.token(), Map.of()).status()).isEqualTo(404);
    }

    @Test
    void shippedOrderCannotBeCancelledByTheCustomer() throws Exception {
        Customer customer = signUp("late@example.com");
        String id = post("/api/orders", customer.token(), order("p4", 500, 0, "pay_2")).json().get("id").asText();
        jdbc.update("update shop_orders set status = 'Shipped' where id = ?", id);

        assertThat(post("/api/orders/" + id + "/cancel", customer.token(), Map.of()).status()).isEqualTo(409);
    }

    @Test
    void returnsAreTiedToTheCustomersOwnOrder() throws Exception {
        Customer customer = signUp("returner@example.com");
        Customer other = signUp("other@example.com");
        String id = post("/api/orders", customer.token(), order("p5", 500, 0, "pay_3")).json().get("id").asText();
        Map<String, Object> request = new HashMap<>(Map.of("orderId", id, "productId", "p5", "productName", "P",
                "customerId", other.id(), "customerName", "C", "reason", "fit", "refundAmount", 50_000,
                "status", "Refund Completed"));

        assertThat(post("/api/returns", other.token(), request).status()).isEqualTo(404);
        assertThat(post("/api/returns", customer.token(), request).status()).as("not delivered yet").isEqualTo(409);
        jdbc.update("update shop_orders set status = 'Delivered', items_json = ? where id = ?",
                "[{\"productId\":\"p5\",\"selectedSize\":\"M\",\"qty\":2,\"price\":300}]", id);
        request.put("qty", 2);
        Response created = post("/api/returns", customer.token(), request);
        assertThat(created.status()).as(created.body()).isEqualTo(200);
        assertThat(created.json().get("status").asText()).isEqualTo("Return Requested");
        assertThat(created.json().get("customerId").asText()).isEqualTo(customer.id());
        assertThat(created.json().get("refundAmount").decimalValue()).isEqualByComparingTo("500");
        assertThat(post("/api/returns", customer.token(), request).status()).as("the same piece twice").isEqualTo(409);
    }

    @Test
    void giftCardPaysOutOncePerCustomer() throws Exception {
        Customer customer = signUp("gift@example.com");
        jdbc.update("insert into wallet_gift_cards (id, code, amount, usage_type, status) "
                + "values ('g1', 'GIFT', 250, 'unlimited', 'Active')");

        assertThat(post("/api/wallet/redeem", customer.token(), Map.of("code", "gift")).status()).isEqualTo(200);
        assertThat(post("/api/wallet/redeem", customer.token(), Map.of("code", "GIFT")).status()).isEqualTo(400);
        assertThat(balance(customer.id())).isEqualTo(250);
        assertThat(jdbc.queryForObject("select used_count from wallet_gift_cards where id = 'g1'", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void reviewsHideTheReviewersEmailFromThePublic() throws Exception {
        Customer customer = signUp("reviewer@example.com");
        String id = post("/api/orders", customer.token(), order("p6", 500, 0, "pay_6")).json().get("id").asText();
        jdbc.update("update shop_orders set status = 'Delivered' where id = ?", id);
        post("/api/reviews", customer.token(), Map.of("productId", "p6", "userName", "R", "rating", 5,
                "comment", "good", "userEmail", "someone-else@example.com"));

        assertThat(get("/api/reviews", null).body()).contains("good").doesNotContain("@example.com");
        assertThat(jdbc.queryForObject("select user_email from product_reviews where product_id = 'p6'", String.class))
                .isEqualTo(customer.email());
    }

    @Test
    void printedPagesEscapeCustomerText() throws Exception {
        Customer customer = signUp("xss@example.com");
        Map<String, Object> order = order("p7", 500, 0, "pay_4");
        order.put("address", "<script>steal()</script>");
        String id = post("/api/orders", customer.token(), order).json().get("id").asText();

        assertThat(get("/api/orders/" + id + "/print-invoice", customer.token()).body())
                .contains("&lt;script&gt;steal()").doesNotContain("<script>steal()");
    }

    @Test
    void razorpayWebhookNeedsAValidSignature() throws Exception {
        String body = "{\"event\":\"payment.failed\",\"payload\":{}}";
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("test-webhook-secret".getBytes(), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal(body.getBytes()));

        for (String path : List.of("/api/webhooks/razorpay", "/webhooks/razorpay")) {
            assertThat(webhook(path, "X-Razorpay-Signature", null, body)).isEqualTo(401);
            assertThat(webhook(path, "X-Razorpay-Signature", "bad", body)).isEqualTo(401);
            assertThat(webhook(path, "X-Razorpay-Signature", signature, body)).isEqualTo(200);
        }
    }

    @Test
    void shippingWebhookNeedsTheToken() throws Exception {
        Customer customer = signUp("ship@example.com");
        String id = post("/api/orders", customer.token(), order("p8", 500, 0, "pay_5")).json().get("id").asText();
        String body = "{\"order_id\":\"" + id + "\",\"current_status\":\"Delivered\"}";

        assertThat(webhook("/api/fulfillment-updates", "x-api-key", null, body)).isEqualTo(401);
        assertThat(webhook("/api/fulfillment-updates", "x-api-key", "guess", body)).isEqualTo(401);
        assertThat(orderStatus(id)).isEqualTo("Processing");
        assertThat(webhook("/api/fulfillment-updates", "x-api-key", "test-shipping-token", body)).isEqualTo(200);
        assertThat(orderStatus(id)).isEqualTo("Delivered");
    }

    private int webhook(String path, String header, String value, String body) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        if (value != null) {
            headers.set(header, value);
        }
        return mvc.perform(MockMvcRequestBuilders.post(path).headers(headers)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
    }

    private String orderStatus(String id) {
        return jdbc.queryForObject("select status from shop_orders where id = ?", String.class, id);
    }

    private void product(String id, int stock) {
        jdbc.update("insert into admin_product_catalog (id, name, price, stock_per_size_json, stock_quantity) "
                + "values (?, 'P', '200', ?, ?)", id, "{\"M\":" + stock + "}", stock);
    }

    private int stock(String id) {
        return jdbc.queryForObject("select stock_quantity from admin_product_catalog where id = ?", Integer.class, id);
    }

    private static Map<String, Object> order(String product, int total, int wallet, String paymentId) {
        Map<String, Object> body = new HashMap<>();
        body.put("itemsJson", ITEMS.formatted(product));
        body.put("address", "Somewhere 560038");
        body.put("total", total);
        body.put("walletAmountUsed", wallet);
        body.put("razorpayAmountPaid", total - wallet);
        body.put("razorpayOrderId", "order_1");
        body.put("razorpayPaymentId", paymentId);
        body.put("razorpaySignature", "sig");
        return body;
    }
}
