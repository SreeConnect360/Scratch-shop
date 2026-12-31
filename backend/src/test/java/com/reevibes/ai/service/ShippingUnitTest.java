package com.reevibes.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.security.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.manyTimes;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ShippingUnitTest {

    private static final String API = "https://apiv2.shiprocket.in/v1/external";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final DeliveryAddress ADDRESS = new DeliveryAddress(
            "Asha Rao", "9876501234", "12 Lake Road", "Kakinada", "Andhra Pradesh", "533001");
    private static final String WAREHOUSE = """
            {"data":{"shipping_address":[{"pickup_location":"Other","city":"Elsewhere"},
             {"pickup_location":"Warehouse","name":"Store","address":"1 Main Road","city":"Kakinada",
              "state":"Andhra Pradesh","pin_code":"533001","phone":"9000000000","email":"s@example.com"}]}}""";

    private ShiprocketService shiprocket;
    private MockRestServiceServer server;

    @BeforeEach
    void setUp() {
        shiprocket = new ShiprocketService(JSON, "api@example.com", "test-only", "warehouse");
        server = MockRestServiceServer.bindTo(shiprocket.http()).ignoreExpectOrder(true).build();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Asha Rao, 12 Lake Road, Kakinada, Andhra Pradesh - 533001, Phone: +91 98765 01234",
            "Asha Rao, 12 Lake Road, Kakinada, Andhra Pradesh, 533001, Kakinada, Andhra Pradesh, 533001, Phone: 09876501234",
            "{\"name\":\"Asha Rao\",\"street\":\"12 Lake Road\",\"city\":\"Kakinada\",\"state\":\"Andhra Pradesh\",\"pincode\":\"533001\",\"phone\":\"9876501234\"}",
            "{\"name\":\"Asha Rao\",\"address\":\"Asha Rao, 12 Lake Road, Kakinada, Andhra Pradesh - 533001\",\"phone\":\"9876501234\"}"})
    void readsEveryAddressFormatCheckoutHasSaved(String saved) {
        assertThat(DeliveryAddress.parse(saved, JSON)).isEqualTo(ADDRESS);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Asha, 5-1 Main Road, Kakinada, 533001, Kakinada (Urban), Andhra Pradesh, 533001, Phone: 9876501234 | Asha | 5-1 Main Road, Kakinada | Kakinada (Urban)",
            "Asha, Kakinada, Andhra Pradesh - 533001, Phone: 9876501234 | Asha | '' | Kakinada",
            "Asha, 12 Lake Road, Gandhi Nagar, Kakinada, Andhra Pradesh - 533001, Phone: 9876501234 | Asha | 12 Lake Road, Gandhi Nagar | Kakinada"})
    void theNameIsNeverPutIntoTheStreet(String saved, String name, String street, String city) {
        DeliveryAddress address = DeliveryAddress.parse(saved, JSON);

        assertThat(address.name()).isEqualTo(name);
        assertThat(address.street()).isEqualTo(street);
        assertThat(address.city()).isEqualTo(city);
        assertThat(address.state()).isEqualTo("Andhra Pradesh");
        assertThat(address.pincode()).isEqualTo("533001");
    }

    @Test
    void addressSurvivesBeingStoredAndReadAgain() {
        assertThat(DeliveryAddress.parse(ADDRESS.asText(), JSON)).isEqualTo(ADDRESS);
    }

    @Test
    void missingAddressPartsAreNamedInsteadOfInvented() {
        DeliveryAddress address = DeliveryAddress.parse("somewhere in town", JSON);

        assertThat(address.missing()).contains("name", "10-digit mobile number", "city", "state", "6-digit PIN code");
        assertThatThrownBy(address::requireComplete).isInstanceOf(ApiException.class).hasMessageContaining("PIN");
        assertThat(address.with(Map.of("name", "Asha Rao", "phone", "9876501234", "street", "12 Lake Road",
                "city", "Kakinada", "state", "Andhra Pradesh", "pincode", "533001"))).isEqualTo(ADDRESS);
    }

    @ParameterizedTest
    @CsvSource({
            "AWB ASSIGNED, Accepted, Ready to Ship", "PICKUP SCHEDULED, Accepted, Ready to Ship",
            "PICKED UP, Ready to Ship, Shipped", "In Transit-EN-ROUTE, Ready to Ship, Shipped",
            "OUT FOR DELIVERY, Shipped, Out for Delivery", "UNDELIVERED, Out for Delivery, Out for Delivery",
            "DELIVERED, Out for Delivery, Delivered", "IN TRANSIT, Delivered, Delivered",
            "RTO INITIATED, Shipped, Returning to Store", "RTO DELIVERED, Returning to Store, Returned to Store",
            "CANCELED, Accepted, Shipment Cancelled", "CANCELED, Cancelled, Cancelled",
            "NEW, Accepted, Accepted", "PICKUP SCHEDULED, Shipped, Shipped"})
    void mapsCourierWordsToOrderStatus(String courier, String current, String expected) {
        assertThat(ShipmentStatus.forOrder(courier, current)).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({
            "RETURN PICKUP SCHEDULED, Return Approved, Pickup Scheduled", "RETURN IN TRANSIT, Pickup Scheduled, In Transit",
            "RETURN DELIVERED, In Transit, Item Received", "RETURN CANCELLED, Return Approved, Pickup Cancelled",
            "RETURN DELIVERED, Refund Completed, Refund Completed", "RETURN DELIVERED, Rejected, Rejected"})
    void mapsCourierWordsToReturnStatus(String courier, String current, String expected) {
        assertThat(ShipmentStatus.forReturn(courier, current)).isEqualTo(expected);
    }

    @Test
    void orderIsSentWithTheRealAmountsAndAddress() {
        allowSignIn();
        server.expect(requestTo(API + "/orders/create/adhoc"))
                .andExpect(jsonPath("$.order_id").value("ORD-1"))
                .andExpect(jsonPath("$.pickup_location").value("Warehouse"))
                .andExpect(jsonPath("$.billing_pincode").value("533001"))
                .andExpect(jsonPath("$.billing_phone").value("9876501234"))
                .andExpect(jsonPath("$.payment_method").value("COD"))
                .andExpect(jsonPath("$.order_items[0].units").value(2))
                .andExpect(jsonPath("$.order_items[0].selling_price").value(1599.50))
                .andExpect(jsonPath("$.sub_total").value(3000))
                .andExpect(jsonPath("$.total_discount").value(199.00))
                .andRespond(withSuccess("{\"order_id\":77,\"shipment_id\":88}", MediaType.APPLICATION_JSON));

        assertThat(create("Cash on Delivery (COD)")).isEqualTo(new ShiprocketService.Registration("77", "88"));
    }

    @Test
    void refusalsCarryShiprocketsOwnReason() {
        allowSignIn();
        server.expect(requestTo(API + "/orders/create/adhoc")).andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"message\":\"The given data was invalid.\",\"errors\":{\"billing_phone\":[\"Phone is invalid.\"]}}"));

        assertThatThrownBy(() -> create("Razorpay Gateway")).isInstanceOf(ApiException.class)
                .hasMessageContaining("The given data was invalid. Phone is invalid.");
    }

    @Test
    void successWithoutAnOrderNumberIsARefusal() {
        allowSignIn();
        server.expect(requestTo(API + "/orders/create/adhoc"))
                .andRespond(withSuccess("{\"message\":\"Wrong Pickup location entered.\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> create("Razorpay Gateway")).hasMessageContaining("Wrong Pickup location");
    }

    @Test
    void wrongApiUserIsExplained() {
        server.expect(requestTo(API + "/auth/login")).andRespond(withStatus(HttpStatus.FORBIDDEN));

        assertThatThrownBy(() -> create("Razorpay Gateway")).hasMessageContaining("API user");
    }

    @Test
    void returnsAreCollectedFromTheCustomerAndSentToTheWarehouse() {
        allowSignIn();
        ReturnRequest request = new ReturnRequest();
        request.setProductId("p1");
        request.setProductName("Shirt");
        request.setQty(1);
        request.setRefundAmount(new BigDecimal("900"));
        server.expect(requestTo(API + "/orders/create/return"))
                .andExpect(jsonPath("$.pickup_customer_name").value("Asha"))
                .andExpect(jsonPath("$.pickup_pincode").value("533001"))
                .andExpect(jsonPath("$.shipping_customer_name").value("Store"))
                .andExpect(jsonPath("$.shipping_address").value("1 Main Road"))
                .andRespond(withSuccess("{\"order_id\":5,\"shipment_id\":6}", MediaType.APPLICATION_JSON));

        assertThat(shiprocket.createReturn(request, "RET-1", ADDRESS, "a@example.com",
                ShiprocketService.Parcel.DEFAULT).orderId()).isEqualTo("5");
    }

    @Test
    void progressReadsCourierAndScans() {
        allowSignIn();
        server.expect(requestTo(API + "/orders/show/77")).andRespond(withSuccess(
                "{\"data\":{\"status\":\"PICKUP SCHEDULED\",\"shipments\":{\"awb\":\"AWB9\",\"courier\":\"Delhivery\"}}}",
                MediaType.APPLICATION_JSON));
        server.expect(requestTo(API + "/courier/track/awb/AWB9")).andRespond(withSuccess("""
                {"tracking_data":{"track_status":1,"shipment_track":[{"current_status":"In Transit"}],
                 "shipment_track_activities":[{"activity":"Left hub"}],"etd":"2027-01-02"}}""", MediaType.APPLICATION_JSON));

        ShiprocketService.Progress progress = shiprocket.progress("77");

        assertThat(progress.status()).isEqualTo("In Transit");
        assertThat(progress.awb()).isEqualTo("AWB9");
        assertThat(progress.courier()).isEqualTo("Delhivery");
        assertThat(progress.scans()).hasSize(1);
    }

    private void allowSignIn() {
        server.expect(manyTimes(), requestTo(API + "/auth/login"))
                .andRespond(withSuccess("{\"token\":\"t\"}", MediaType.APPLICATION_JSON));
        server.expect(org.springframework.test.web.client.ExpectedCount.between(0, 5),
                requestTo(API + "/settings/company/pickup")).andRespond(withSuccess(WAREHOUSE, MediaType.APPLICATION_JSON));
    }

    private ShiprocketService.Registration create(String paymentMethod) {
        ShopOrder order = new ShopOrder();
        order.setId("ORD-1");
        order.setTotal(new BigDecimal("3000"));
        order.setPaymentMethod(paymentMethod);
        return shiprocket.createOrder(order, order.getId(),
                List.of(Map.of("productId", "p1", "name", "Shirt", "selectedSize", "M", "qty", 2, "price", "₹1,599.50")),
                ADDRESS, "a@example.com", ShiprocketService.Parcel.DEFAULT);
    }
}
