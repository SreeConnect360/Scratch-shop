package com.reevibes.ai;

import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.service.RazorpayClient;
import com.reevibes.ai.service.ShiprocketService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FulfillmentTest extends ApiTestBase {

    private static final String ADDRESS = "Asha Rao, 12 Lake Road, Kakinada, Andhra Pradesh - 533001, Phone: 9876501234";
    private static final ApiException REFUSED = new ApiException(HttpStatus.FAILED_DEPENDENCY, "Phone is invalid.");
    private static int sequence;

    @Value("${shiprocket.webhook.token}") private String webhookToken;
    private String admin;
    private Customer customer;
    private String product;

    @BeforeEach
    void people() throws Exception {
        sequence++;
        admin = adminToken("owner" + sequence + "@example.com");
        customer = signUp("shopper" + sequence + "@example.com");
        product = "ship-p" + sequence;
        jdbc.update("insert into admin_product_catalog (id, name, price) values (?, 'Shirt', '500')", product);
        jdbc.update("update customer_accounts set wallet_balance = 5000 where id = ?", customer.id());
        when(shiprocket.createOrder(any(), any(), any(), any(), any(), any()))
                .thenReturn(new ShiprocketService.Registration("SR" + sequence, "SH" + sequence));
        when(shiprocket.createReturn(any(), any(), any(), any(), any()))
                .thenReturn(new ShiprocketService.Registration("RR" + sequence, "RS" + sequence));
        when(razorpay.refund(any(), any(), any(), any())).thenReturn(new RazorpayClient.Refund("rfnd_" + sequence, true));
    }

    @Test
    void checkoutDoesNotReachShiprocketUntilTheOwnerConfirms() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        verify(shiprocket, never()).createOrder(any(), any(), any(), any(), any(), any());

        Response confirmed = post("/api/orders/" + id + "/accept", admin, null);
        post("/api/orders/" + id + "/accept", admin, null);

        assertThat(confirmed.status()).as(confirmed.body()).isEqualTo(200);
        assertThat(confirmed.json().get("status").asText()).isEqualTo("Accepted");
        assertThat(confirmed.json().get("shiprocketOrderId").asText()).isEqualTo("SR" + sequence);
        verify(shiprocket, times(1)).createOrder(any(), eq(id), any(), any(), eq(customer.email()), any());
    }

    @Test
    void refusedOrderStaysUnconfirmedAndShowsTheReason() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        doThrow(REFUSED).when(shiprocket).createOrder(any(), any(), any(), any(), any(), any());

        Response refused = post("/api/orders/" + id + "/accept", admin, null);

        assertThat(refused.status()).isEqualTo(424);
        assertThat(refused.json().get("message").asText()).contains("Phone is invalid.");
        assertThat(order(id, "status")).isEqualTo("Processing");
    }

    @Test
    void incompleteAddressCanBeCorrectedWhileConfirming() throws Exception {
        String id = walletOrder(1000, "Kakinada");
        assertThat(get("/api/orders/" + id + "/shipment-draft", admin).json().get("missing")).isNotEmpty();
        assertThat(post("/api/orders/" + id + "/accept", admin, null).status()).isEqualTo(400);

        Response fixed = post("/api/orders/" + id + "/accept", admin, Map.of("name", "Asha Rao", "phone", "9876501234",
                "street", "12 Lake Road", "city", "Kakinada", "state", "Andhra Pradesh", "pincode", "533001"));

        assertThat(fixed.status()).as(fixed.body()).isEqualTo(200);
        assertThat(order(id, "address")).isEqualTo(ADDRESS);
    }

    @Test
    void customersCannotConfirmOrRefund() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        for (String action : List.of("accept", "refund-payment")) {
            assertThat(post("/api/orders/" + id + "/" + action, customer.token(), null).status()).isEqualTo(403);
        }
        assertThat(call(HttpMethod.PUT, "/api/orders/" + id + "/status", customer.token(),
                Map.of("status", "Delivered")).status()).isEqualTo(403);
    }

    @Test
    void courierUpdatesMoveTheOrderAndOldParcelsAreIgnored() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        post("/api/orders/" + id + "/accept", admin, null);

        assertThat(webhook(Map.of("sr_order_id", "SR" + sequence, "order_id", id, "awb", "AWB" + sequence,
                "current_status", "PICKED UP", "courier_name", "Delhivery"))).isEqualTo("updated");
        assertThat(order(id, "status")).isEqualTo("Shipped");
        assertThat(order(id, "tracking_number")).isEqualTo("AWB" + sequence);

        assertThat(webhook(Map.of("sr_order_id", "another", "order_id", id, "current_status", "CANCELED")))
                .isEqualTo("ignored");
        assertThat(order(id, "status")).isEqualTo("Shipped");
    }

    @Test
    void anOrderTheCourierCancelsIsCancelledAndPaidBackAtOnce() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        post("/api/orders/" + id + "/accept", admin, null);
        assertThat(balance(customer.id())).isEqualTo(4000);

        webhook(Map.of("sr_order_id", "SR" + sequence, "current_status", "CANCELED"));
        webhook(Map.of("sr_order_id", "SR" + sequence, "current_status", "CANCELED"));

        assertThat(order(id, "status")).isEqualTo("Cancelled");
        assertThat(order(id, "refund_status")).isEqualTo("Completed");
        assertThat(balance(customer.id())).isEqualTo(5000);
        verify(shiprocket, never()).cancelOrder(any());
        assertThat(titles()).contains("Order cancelled", "₹1000 is back in your wallet");
    }

    @Test
    void anOrderWhoseShipmentWasCancelledEarlierStillPaysTheCustomerBack() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        jdbc.update("update shop_orders set status = 'Shipment Cancelled' where id = ?", id);

        assertThat(post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "Our own words")).status()).isEqualTo(200);

        assertThat(balance(customer.id())).isEqualTo(5000);
        assertThat(get("/api/orders", customer.token()).json().get(0).get("cancelReason").asText()).isEqualTo("Our own words");
    }

    @Test
    void anOrderCancelledBeforeRefundsWereAutomaticIsPaidBackByTheButton() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        jdbc.update("update shop_orders set status = 'Cancelled' where id = ?", id);

        post("/api/orders/" + id + "/refund-payment", admin, null);
        post("/api/orders/" + id + "/refund-payment", admin, null);

        assertThat(balance(customer.id())).isEqualTo(5000);
        assertThat(order(id, "payment_status")).isEqualTo("Refunded");
    }

    @Test
    void cancelIsUndoneWhenShiprocketRefusesIt() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        post("/api/orders/" + id + "/accept", admin, null);
        doThrow(REFUSED).when(shiprocket).cancelOrder("SR" + sequence);

        assertThat(post("/api/orders/" + id + "/cancel", admin, Map.of("reason", "x")).status()).isEqualTo(424);

        assertThat(order(id, "status")).isEqualTo("Accepted");
        assertThat(balance(customer.id())).isEqualTo(4000);
    }

    @Test
    void cancelledSplitOrderReturnsBothPartsByItself() throws Exception {
        String id = splitOrder(1000, 400);
        post("/api/orders/" + id + "/cancel", customer.token(), Map.of("reason", "x"));
        post("/api/orders/" + id + "/refund-payment", admin, null);

        assertThat(balance(customer.id())).isEqualTo(5000);
        verify(razorpay, times(1)).refund(any(), eq(new BigDecimal("600.00")), any(), any());
        assertThat(order(id, "payment_status")).isEqualTo("Refunded");
    }

    @Test
    void theOwnersCourierIsShownToTheCustomerWithItsLink() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        assertThat(courier(id, admin, "Delhivery", "DL 1", "https://www.delhivery.com/x").status()).isEqualTo(400);
        assertThat(courier(id, admin, "Delhivery", "DL123", "javascript:alert(1)").status()).isEqualTo(400);
        assertThat(courier(id, customer.token(), "Delhivery", "DL123", "").status()).isEqualTo(403);
        assertThat(courier(id, admin, "Delhivery", "DL123", "https://www.delhivery.com/track-v2/package/DL123").status()).isEqualTo(200);
        assertThat(post("/api/orders/" + id + "/accept", admin, null).status()).as("not to Shiprocket as well").isEqualTo(409);

        Response moved = call(HttpMethod.PUT, "/api/orders/" + id + "/status", admin,
                Map.of("status", "Shipped", "place", "Vizag hub", "note", "Reached the hub"));
        assertThat(moved.status()).as(moved.body()).isEqualTo(200);

        var seen = get("/api/orders", customer.token()).json().get(0);
        assertThat(seen.get("trackingNumber").asText()).isEqualTo("DL123");
        assertThat(seen.get("trackingUrl").asText()).startsWith("https://www.delhivery.com/");
        assertThat(seen.get("events").get(0).get("place").asText()).isEqualTo("Vizag hub");
        assertThat(seen.toString().toLowerCase()).doesNotContain("shiprocket", "refundproblem");
        assertThat(titles()).contains("Order shipped", "Your parcel is on its way");
    }

    @Test
    void theAddressFieldsReachTheCourierAsTheCustomerTypedThem() throws Exception {
        String street = "5-1-12 Main Road, Kakinada, 533001";
        Response placed = post("/api/orders", customer.token(), Map.of("total", 1000, "walletAmountUsed", 1000, "razorpayAmountPaid", 0,
                "address", "Asha Rao, " + street + ", Kakinada, Andhra Pradesh - 533003, Phone: 9876501234",
                "deliverTo", Map.of("name", "Asha Rao", "phone", "+91 98765 01234", "street", street, "city", "Kakinada",
                        "district", "Kakinada", "state", "Andhra Pradesh", "pincode", "533003"),
                "itemsJson", "[{\"productId\":\"" + product + "\",\"selectedSize\":\"M\",\"qty\":2}]"));

        var draft = get("/api/orders/" + placed.json().get("id").asText() + "/shipment-draft", admin).json();

        assertThat(draft.get("missing")).isEmpty();
        assertThat(draft.get("address").get("name").asText()).isEqualTo("Asha Rao");
        assertThat(draft.get("address").get("street").asText()).isEqualTo(street);
        assertThat(draft.get("address").get("pincode").asText()).isEqualTo("533003");
    }

    @Test
    void returnGoesFromRequestToSplitRefundOnce() throws Exception {
        String id = splitOrder(1000, 400);
        String ret = returnOf(id, 500);
        assertThat(post("/api/returns/" + ret + "/process-refund", admin, null).status()).isEqualTo(409);
        assertThat(post("/api/returns/" + ret + "/accept", admin, null).status()).isEqualTo(200);
        assertThat(webhook(Map.of("sr_order_id", "RR" + sequence, "awb", "RAWB" + sequence,
                "current_status", "RETURN DELIVERED"))).isEqualTo("updated");
        assertThat(returned(ret, "status")).isEqualTo("Item Received");

        Response refund = post("/api/returns/" + ret + "/process-refund", admin, null);
        post("/api/returns/" + ret + "/process-refund", admin, null);

        assertThat(refund.json().get("status").asText()).as(refund.body()).isEqualTo("Refund Completed");
        verify(razorpay, times(1)).refund(any(), eq(new BigDecimal("300.00")), any(), any());
        assertThat(balance(customer.id())).isEqualTo(4600 + 200);
        assertThat(order(id, "payment_status")).isEqualTo("Partially Refunded");
    }

    @Test
    void refusedPickupLeavesTheReturnWaiting() throws Exception {
        String ret = returnOf(walletOrder(1000, ADDRESS), 500);
        doThrow(REFUSED).when(shiprocket).createReturn(any(), any(), any(), any(), any());

        assertThat(post("/api/returns/" + ret + "/accept", admin, null).status()).isEqualTo(424);
        assertThat(returned(ret, "status")).isEqualTo("Return Requested");

        assertThat(post("/api/returns/" + ret + "/accept", admin, Map.of("pickup", false)).status()).isEqualTo(200);
        assertThat(returned(ret, "status")).isEqualTo("Return Approved");
    }

    @Test
    void refusedRefundChangesNothing() throws Exception {
        String ret = received(splitOrder(1000, 400), 1000);
        doThrow(REFUSED).when(razorpay).refund(any(), any(), any(), any());

        assertThat(post("/api/returns/" + ret + "/process-refund", admin, null).status()).isEqualTo(424);

        assertThat(returned(ret, "status")).isEqualTo("Item Received");
        assertThat(balance(customer.id())).isEqualTo(4600);
    }

    @Test
    void returnsOfOneOrderCannotExceedItsTotal() throws Exception {
        String id = walletOrder(1000, ADDRESS);
        String first = received(id, 700);
        String second = received(id, 700);
        // Older requests could ask for more than the piece cost.
        jdbc.update("update return_requests set refund_amount = 700 where order_id = ?", id);

        assertThat(post("/api/returns/" + first + "/process-refund", admin, null).status()).isEqualTo(200);
        assertThat(post("/api/returns/" + second + "/process-refund", admin, null).status()).isEqualTo(409);

        assertThat(balance(customer.id())).isEqualTo(4000 + 700);
    }

    @Test
    void customersCanPrintTheirReceipt() throws Exception {
        String id = walletOrder(1000, ADDRESS);

        assertThat(get("/api/orders/" + id + "/invoice", customer.token()).json().get("invoiceUrl").asText())
                .endsWith("/invoice.pdf");
        assertThat(get("/api/orders/" + id + "/print-invoice", customer.token()).body())
                .contains("Invoice", "₹500", "₹1,000").doesNotContain("GSTIN");
        // The app asks for a PDF by name; nobody else gets this one.
        var file = mvc.perform(MockMvcRequestBuilders.get("/api/orders/" + id + "/invoice.pdf")
                .header("Authorization", "Bearer " + customer.token()).header("Accept", "application/pdf")).andReturn().getResponse();
        assertThat(file.getStatus()).isEqualTo(200);
        assertThat(file.getContentType()).isEqualTo("application/pdf");
        assertThat(new String(file.getContentAsByteArray(), 0, 5, java.nio.charset.StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
        assertThat(get("/api/orders/" + id + "/invoice.pdf", signUp("nosy" + sequence + "@example.com").token()).status()).isEqualTo(404);
        assertThat(get("/api/orders/" + id + "/invoice.pdf", null).status()).isEqualTo(401);
    }

    @Test
    void sharePicturesAreForListedProductsAndNeverReachIntoTheServersNetwork() throws Exception {
        jdbc.update("insert into admin_product_catalog (id, name, price, image) values ('share-inner', 'Shirt', '500', 'https://127.0.0.1/a.jpg')");
        jdbc.update("insert into admin_product_catalog (id, name, price, image, visibility) values ('share-hidden', 'Shirt', '500', 'https://example.com/a.jpg', 'HIDDEN')");

        assertThat(get("/api/products/share-inner/share.jpg", null).status()).isEqualTo(302);
        assertThat(get("/api/products/share-hidden/share.jpg", null).status()).isEqualTo(404);
        assertThat(get("/api/products/nothing/share.jpg", null).status()).isEqualTo(404);
        assertThat(get("/api/products", null).body()).contains("\"showCardDiscount\":true");
    }

    private Response courier(String id, String token, String name, String number, String link) throws Exception {
        return call(HttpMethod.PUT, "/api/orders/" + id + "/courier", token,
                Map.of("courier", name, "trackingNumber", number, "trackingUrl", link));
    }

    private List<String> titles() {
        return jdbc.queryForList("select title from shop_notifications where user_id = ?", String.class, customer.id());
    }

    private String received(String orderId, int amount) throws Exception {
        String ret = returnOf(orderId, amount);
        post("/api/returns/" + ret + "/accept", admin, Map.of("pickup", false));
        assertThat(post("/api/returns/" + ret + "/receive", admin, null).status()).isEqualTo(200);
        return ret;
    }

    private String returnOf(String orderId, int amount) throws Exception {
        jdbc.update("update shop_orders set status = 'Delivered' where id = ?", orderId);
        Response created = post("/api/returns", customer.token(), Map.of("orderId", orderId, "productId", product,
                "productName", "Shirt", "customerName", "Asha", "reason", "Size", "qty", 1, "selectedSize", "M",
                "refundAmount", amount));
        assertThat(created.status()).as(created.body()).isEqualTo(200);
        return created.json().get("id").asText();
    }

    private String walletOrder(int total, String address) throws Exception {
        return place(total, total, address);
    }

    private String splitOrder(int total, int wallet) throws Exception {
        return place(total, wallet, ADDRESS);
    }

    private String place(int total, int wallet, String address) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("address", address, "total", total, "walletAmountUsed", wallet,
                "razorpayAmountPaid", total - wallet, "itemsJson", "[{\"productId\":\"" + product
                        + "\",\"name\":\"Shirt\",\"selectedSize\":\"M\",\"qty\":2,\"price\":\"₹500\"}]"));
        if (wallet < total) {
            body.put("razorpayPaymentId", "pay_" + product);
            body.put("razorpayOrderId", "order_" + product);
        }
        Response placed = post("/api/orders", customer.token(), body);
        assertThat(placed.status()).as(placed.body()).isEqualTo(200);
        return placed.json().get("id").asText();
    }

    private String webhook(Map<String, Object> payload) throws Exception {
        String body = mvc.perform(MockMvcRequestBuilders.post("/api/fulfillment-updates").header("x-api-key", webhookToken)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload)))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("status").asText();
    }

    private String order(String id, String column) {
        return jdbc.queryForObject("select " + column + " from shop_orders where id = ?", String.class, id);
    }

    private String returned(String id, String column) {
        return jdbc.queryForObject("select " + column + " from return_requests where id = ?", String.class, id);
    }
}
