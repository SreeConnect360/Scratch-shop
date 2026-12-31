package com.reevibes.ai;

import com.reevibes.ai.push.PushGateway;
import com.reevibes.ai.push.PushSender;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.service.OrderRefunds;
import com.reevibes.ai.service.RazorpayClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Money back after a cancelled order, money into the wallet, quick offers and cash on delivery. */
class RefundsAndOffersTest extends ApiTestBase {

    private static int sequence;

    @Value("${razorpay.webhook.secret}") private String webhookSecret;
    @Autowired private OrderRefunds refunds;
    @Autowired private PushSender sender;
    private String admin;
    private Customer customer;
    private String product;

    @BeforeEach
    void shop() throws Exception {
        sequence++;
        admin = adminToken("money-owner" + sequence + "@example.com");
        customer = signUp("money" + sequence + "@example.com");
        product = "offer-p" + sequence;
        jdbc.update("insert into admin_product_catalog (id, name, price, in_stock, stock_quantity) values (?, 'Shirt', '1000', true, 100)", product);
        jdbc.update("update customer_accounts set wallet_balance = 5000 where id = ?", customer.id());
        when(razorpay.requirePaid(any(), any(), any(), any())).thenReturn("UPI (asha@okaxis)");
        when(razorpay.createOrder(any())).thenAnswer(call -> new HashMap<>(Map.of("id", "order_new" + System.nanoTime())));
    }

    @Test
    void anOnlinePaymentGoesBackToTheSameAccountAndTheCustomerFollowsIt() throws Exception {
        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_a" + sequence, false));
        String id = payOnline(1000);

        post("/api/orders/" + id + "/cancel", customer.token(), Map.of("reason", "x"));

        var refund = mine(id).get("refund");
        assertThat(refund.get("status").asText()).isEqualTo("Processing");
        assertThat(refund.get("to").asText()).isEqualTo("UPI (asha@okaxis)");
        assertThat(refund.get("amount").asInt()).isEqualTo(1000);
        assertThat(titles()).containsExactly("Refund of ₹1000 started");

        razorpaySays("refund.processed", Map.of("refund", Map.of("entity", Map.of("id", "rfnd_a" + sequence, "amount", 100000,
                "notes", Map.of("order_id", id)))));
        razorpaySays("refund.processed", Map.of("refund", Map.of("entity", Map.of("id", "rfnd_a" + sequence, "amount", 100000,
                "notes", Map.of("order_id", id)))));

        assertThat(mine(id).get("refund").get("status").asText()).isEqualTo("Completed");
        assertThat(order(id, "payment_status")).isEqualTo("Refunded");
        assertThat(titles()).containsExactlyInAnyOrder("Refund of ₹1000 started", "Refund completed");
        assertThat(balance(customer.id())).isEqualTo(5000);
    }

    @Test
    void aRefundRazorpayCannotTakeNowIsAskedForAgainWithoutPayingTwice() throws Exception {
        String id = payOnline(1000);
        doThrow(new ApiException(HttpStatus.FAILED_DEPENDENCY, "unreachable")).when(razorpay).refund(any(), any(), any(), any());

        assertThat(post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "Out of stock")).status()).isEqualTo(200);
        assertThat(order(id, "status")).isEqualTo("Cancelled");
        assertThat(order(id, "refund_status")).isEqualTo("Pending");
        assertThat(mine(id).toString()).doesNotContain("unreachable");
        doThrow(new RazorpayClient.RefundRefused("Not enough balance")).when(razorpay).refund(any(), any(), any(), any());
        refunds.lookAfterOpenOnes();
        org.mockito.Mockito.doReturn(new RazorpayClient.Refund("rfnd_b" + sequence, true)).when(razorpay).refund(any(), any(), any(), any());
        refunds.lookAfterOpenOnes();
        refunds.lookAfterOpenOnes();

        ArgumentCaptor<String> keys = ArgumentCaptor.forClass(String.class);
        verify(razorpay, times(3)).refund(any(), any(), keys.capture(), any());
        assertThat(keys.getAllValues()).containsExactly(id + "-cancel-0", id + "-cancel-0", id + "-cancel-1");
        assertThat(order(id, "refund_status")).isEqualTo("Completed");
    }

    @Test
    void aPaymentRefundedInRazorpaysOwnDashboardIsNotWaitedForAnyLonger() throws Exception {
        String id = payOnline(1000);
        doThrow(new RazorpayClient.RefundRefused("Razorpay refused the refund: The payment has been fully refunded already"))
                .when(razorpay).refund(any(), any(), any(), any());

        post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "x"));

        assertThat(order(id, "refund_status")).isEqualTo("Completed");
        assertThat(order(id, "payment_status")).isEqualTo("Refunded");
    }

    @Test
    void aRefundTheBankSentBackWaitsForTheOwner() throws Exception {
        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_c" + sequence, false));
        String id = payOnline(1000);
        post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "x"));
        when(razorpay.refundState(any(), any())).thenReturn("failed");
        refunds.lookAfterOpenOnes();
        assertThat(order(id, "refund_status")).isEqualTo("Failed");

        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_d" + sequence, true));
        assertThat(post("/api/orders/" + id + "/refund-payment", admin, null).status()).isEqualTo(200);

        assertThat(order(id, "refund_status")).isEqualTo("Completed");
        assertThat(order(id, "refund_reference")).isEqualTo("rfnd_d" + sequence);
    }

    @Test
    void moneyAddedToTheWalletCountsOnceAndNeverPaysForAnOrderToo() throws Exception {
        for (Object wrong : List.of(0, -5, 1.5, 50_001)) {
            assertThat(post("/api/wallet/topup", customer.token(), Map.of("amount", wrong)).status()).as("" + wrong).isEqualTo(400);
        }
        var started = post("/api/wallet/topup", customer.token(), Map.of("amount", 200)).json();
        assertThat(started.get("amount").asInt()).isEqualTo(20_000);
        String orderId = started.get("orderId").asText();
        Map<String, String> paid = Map.of("razorpay_order_id", orderId, "razorpay_payment_id", "pay_top" + sequence, "razorpay_signature", "s");
        Customer other = signUp("money-other" + sequence + "@example.com");

        assertThat(post("/api/wallet/topup/confirm", other.token(), paid).status()).isEqualTo(404);
        assertThat(post("/api/wallet/topup/confirm", customer.token(), paid).json().get("walletBalance").asInt()).isEqualTo(5200);
        post("/api/wallet/topup/confirm", customer.token(), paid);
        razorpaySays("payment.captured", Map.of("payment", Map.of("entity", Map.of("id", "pay_top" + sequence, "order_id", orderId, "amount", 20_000))));
        assertThat(balance(customer.id())).isEqualTo(5200);
        assertThat(titles()).containsExactly("₹200 added to your wallet");

        Map<String, Object> reused = order(200, 0, 1);
        reused.putAll(Map.of("razorpayOrderId", orderId, "razorpayPaymentId", "pay_top" + sequence, "razorpaySignature", "s", "razorpayAmountPaid", 200));
        assertThat(post("/api/orders", customer.token(), reused).status()).isEqualTo(402);
    }

    @Test
    void moneyArrivesEvenWhenThePageWasClosedAfterPaying() throws Exception {
        String orderId = post("/api/wallet/topup", customer.token(), Map.of("amount", 300)).json().get("orderId").asText();

        razorpaySays("payment.captured", Map.of("payment", Map.of("entity", Map.of("id", "pay_late" + sequence, "order_id", orderId, "amount", 30_000))));

        assertThat(balance(customer.id())).isEqualTo(5300);
    }

    @Test
    void theOfferPriceHoldsForItsCustomersAndACancelledOrderGivesItsPlaceBack() throws Exception {
        assertThat(offer(admin, 1000, 2).status()).as("not lower").isEqualTo(400);
        assertThat(offer(admin, 700, 0).status()).isEqualTo(400);
        assertThat(offer(customer.token(), 700, 2).status()).isEqualTo(403);
        assertThat(offer(admin, 700, 2).status()).isEqualTo(200);

        String first = post("/api/orders", customer.token(), order(1400, 1400, 2)).json().get("id").asText();
        assertThat(used()).isEqualTo(1);
        assertThat(post("/api/orders", customer.token(), order(1000, 1000, 1)).status()).as("the usual price while the offer runs").isEqualTo(409);
        assertThat(post("/api/orders", customer.token(), order(700, 700, 1)).status()).isEqualTo(200);
        assertThat(used()).isEqualTo(2);
        assertThat(post("/api/orders", customer.token(), order(700, 700, 1)).status()).as("the offer is full").isEqualTo(409);

        post("/api/orders/" + first + "/cancel", customer.token(), Map.of("reason", "x"));
        assertThat(used()).isEqualTo(1);
        assertThat(post("/api/orders", customer.token(), order(700, 700, 1)).status()).isEqualTo(200);
        assertThat(post("/api/orders", customer.token(), order(1000, 1000, 1)).status()).as("back to the usual price").isEqualTo(200);
    }

    @Test
    void someoneWhoWasPayingWhenTheLastPlaceWentKeepsThePrice() throws Exception {
        offer(admin, 700, 1);
        post("/api/orders", customer.token(), order(700, 700, 1));
        Map<String, Object> late = order(700, 0, 1);
        late.putAll(Map.of("razorpayAmountPaid", 700, "razorpayPaymentId", "pay_late_offer" + sequence, "razorpayOrderId", "order_l"));

        Response placed = post("/api/orders", customer.token(), late);

        assertThat(placed.json().get("paymentStatus").asText()).as(placed.body()).isEqualTo("Paid");
        assertThat(placed.json().get("total").asInt()).isEqualTo(700);
    }

    @Test
    void anOldOrderDoesNotChangeANewOfferAndTheOwnerCanEndIt() throws Exception {
        offer(admin, 700, 5);
        String id = post("/api/orders", customer.token(), order(700, 700, 1)).json().get("id").asText();
        offer(admin, 600, 5);
        jdbc.update("update admin_product_catalog set offer_used = 3 where id = ?", product);
        post("/api/orders/" + id + "/cancel", customer.token(), Map.of());
        assertThat(used()).isEqualTo(3);

        assertThat(call(HttpMethod.DELETE, "/api/products/" + product + "/offer", admin, null).status()).isEqualTo(200);
        assertThat(post("/api/orders", customer.token(), order(1000, 1000, 1)).status()).isEqualTo(200);
    }

    @Test
    void cashOnDeliveryWorksOnlyForPiecesTheOwnerAllows() throws Exception {
        Map<String, Object> cash = order(1000, 0, 1);
        cash.put("paymentMethod", "Cash on Delivery");
        assertThat(post("/api/orders", customer.token(), cash).status()).isEqualTo(409);
        jdbc.update("update admin_product_catalog set cod_enabled = true where id = ?", product);

        Response placed = post("/api/orders", customer.token(), cash);

        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        assertThat(placed.json().get("paymentStatus").asText()).isEqualTo("Pending");
        String id = placed.json().get("id").asText();
        post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "x"));
        assertThat(mine(id).get("refund").isNull()).isTrue();
        assertThat(balance(customer.id())).isEqualTo(5000);
    }

    @Test
    void theAdminSeesHowManyBrowsersGotAMessage() throws Exception {
        jdbc.update("delete from shop_notifications");
        jdbc.update("insert into private.push_subscriptions (endpoint, user_id, p256dh, auth) values (?, ?, 'k', 'a')",
                "https://fcm.googleapis.com/fcm/send/count" + sequence, customer.id());
        when(pushGateway.send(any(), any())).thenReturn(CompletableFuture.completedFuture(PushGateway.Result.SENT));
        jdbc.update("insert into shop_notifications (kind, title, user_id) values ('info', 'Hello', ?)", customer.id());

        sender.sendDue();

        assertThat(jdbc.queryForObject("select sent_browsers from shop_notifications where title = 'Hello'", Integer.class)).isEqualTo(1);
        var audience = get("/api/push/audience", admin).json();
        assertThat(audience.get("customers").asInt()).isPositive();
        assertThat(audience.get("phoneProblem").asText()).contains("FIREBASE_SERVICE_ACCOUNT");
    }

    private String payOnline(int total) throws Exception {
        Map<String, Object> body = order(total, 0, 1);
        body.putAll(Map.of("razorpayAmountPaid", total, "razorpayPaymentId", "pay_" + System.nanoTime(), "razorpayOrderId", "order_x"));
        Response placed = post("/api/orders", customer.token(), body);
        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        return placed.json().get("id").asText();
    }

    private Map<String, Object> order(int total, int wallet, int units) {
        return new HashMap<>(Map.of("total", total, "walletAmountUsed", wallet, "razorpayAmountPaid", 0, "address", "Somewhere 560038",
                "itemsJson", "[{\"productId\":\"" + product + "\",\"name\":\"Shirt\",\"selectedSize\":\"M\",\"qty\":" + units + ",\"offerId\":\"made-up\"}]"));
    }

    private Response offer(String token, int price, int customers) throws Exception {
        return call(HttpMethod.PUT, "/api/products/" + product + "/offer", token, Map.of("price", new BigDecimal(price), "customers", customers));
    }

    private int used() {
        return jdbc.queryForObject("select offer_used from admin_product_catalog where id = ?", Integer.class, product);
    }

    private com.fasterxml.jackson.databind.JsonNode mine(String id) throws Exception {
        for (var order : get("/api/orders", customer.token()).json()) {
            if (order.get("id").asText().equals(id)) return order;
        }
        throw new AssertionError("Order " + id + " is not in the customer's list");
    }

    private void razorpaySays(String event, Map<String, Object> payload) throws Exception {
        String body = json.writeValueAsString(Map.of("event", event, "payload", payload));
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(webhookSecret.getBytes(), "HmacSHA256"));
        assertThat(mvc.perform(MockMvcRequestBuilders.post("/api/webhooks/razorpay").contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Razorpay-Signature", HexFormat.of().formatHex(mac.doFinal(body.getBytes("UTF-8"))))).andReturn().getResponse().getContentAsString())
                .contains("\"ok\"");
    }

    private List<String> titles() {
        return jdbc.queryForList("select title from shop_notifications where user_id = ?", String.class, customer.id());
    }

    private String order(String id, String column) {
        return jdbc.queryForObject("select " + column + " from shop_orders where id = ?", String.class, id);
    }
}
