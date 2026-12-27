package com.reevibes.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.reevibes.ai.service.ProductReviewService;
import com.reevibes.ai.service.ShiprocketService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ReviewsAndTrackingTest extends ApiTestBase {

    private static int sequence;
    @Autowired private ProductReviewService reviews;
    private Customer buyer;
    private Customer stranger;
    private String order;

    @BeforeEach
    void anOrder() throws Exception {
        sequence++;
        buyer = signUp("buyer" + sequence + "@rt.example");
        stranger = signUp("stranger" + sequence + "@rt.example");
        order = "ORD-RT" + sequence;
        jdbc.update("""
                insert into shop_orders (id, user_id, order_date, items_json, total, status, address, payment_status,
                  payment_method, shiprocket_order_id, currency)
                values (?, ?, now() - interval '5 days', ?, 1800, 'Shipped',
                  'Asha Rao, 1 Main Road, Kakinada, Andhra Pradesh - 533001, Phone: 9876543210', 'Paid', 'Razorpay Gateway', ?, 'INR')
                """, order, buyer.id(), """
                [{"productId":"shirt","name":"Checked Shirt","image":"https://x.example/a.jpg","price":"₹1,000","qty":1,"selectedSize":"M"},
                 {"productId":"jeans","name":"Jeans","price":1000,"qty":1,"selectedSize":"L"}]""", "SR" + sequence);
    }

    @Test
    void onlyABuyerWhoReceivedThePieceCanReviewIt() throws Exception {
        assertThat(review(buyer, "shirt", 5, "Lovely", List.of()).status()).isEqualTo(403);
        delivered("2 hours");
        assertThat(review(stranger, "shirt", 5, "Fake", List.of()).status()).isEqualTo(403);
        assertThat(review(buyer, "other", 5, "Never bought", List.of()).status()).isEqualTo(403);
        assertThat(post("/api/reviews", null, Map.of("productId", "shirt", "rating", 5)).status()).isEqualTo(401);
        assertThat(review(buyer, "shirt", 6, "Too many stars", List.of()).status()).isEqualTo(400);

        Response saved = review(buyer, "shirt", 4, "Lovely", List.of());

        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("userName").asText()).isEqualTo("Test Person");
        assertThat(saved.json().get("orderId").asText()).isEqualTo(order);
    }

    @Test
    void writingAgainChangesTheSameReviewAndKeepsItHiddenIfTheStoreHidIt() throws Exception {
        delivered("2 hours");
        String id = review(buyer, "shirt", 4, "Lovely", List.of()).json().get("id").asText();
        jdbc.update("update product_reviews set status = 'Hidden' where id = ?", id);

        JsonNode second = review(buyer, "shirt", 2, "Shrunk", List.of()).json();

        assertThat(second.get("id").asText()).isEqualTo(id);
        assertThat(second.get("status").asText()).isEqualTo("Hidden");
        assertThat(jdbc.queryForObject("select count(*) from product_reviews where user_id = ?", Integer.class, buyer.id())).isOne();
    }

    @Test
    void photosAreRedrawnAndServed() throws Exception {
        delivered("2 hours");
        Response saved = review(buyer, "shirt", 5, "", List.of(picture(2400, 1200)));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        String path = saved.json().get("images").asText();

        byte[] shown = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path))
                .andReturn().getResponse().getContentAsByteArray();
        BufferedImage photo = ImageIO.read(new ByteArrayInputStream(shown));
        assertThat(photo.getWidth()).isEqualTo(1600);
        assertThat(photo.getHeight()).isEqualTo(800);

        assertThat(review(buyer, "shirt", 5, "", List.of("data:image/png;base64,PHN2Zz4=")).status()).isEqualTo(400);
        assertThat(review(stranger, "shirt", 5, "", List.of(path)).status()).isEqualTo(403);
        assertThat(review(buyer, "shirt", 5, "", List.of("https://any.example" + path)).json().get("images").asText()).isEqualTo(path);
        review(buyer, "shirt", 5, "", List.of());
        assertThat(get(path, null).status()).isEqualTo(404);
    }

    @Test
    void remindsOnceADayAfterDeliveryAndOnlyAboutPiecesWithoutAReview() throws Exception {
        delivered("2 hours");
        reviews.remind();
        assertThat(reminders()).isZero();

        delivered("2 days");
        reviews.remind();
        reviews.remind();
        assertThat(reminders()).isOne();

        review(buyer, "shirt", 5, "", List.of());
        assertThat(reminders()).isOne();
        review(buyer, "jeans", 5, "", List.of());
        assertThat(reminders()).isZero();
        reviews.remind();
        assertThat(reminders()).isZero();
    }

    @Test
    void noReminderWhenEverythingIsReviewedAlready() throws Exception {
        delivered("2 days");
        review(buyer, "shirt", 5, "", List.of());
        review(buyer, "jeans", 5, "", List.of());
        reviews.remind();
        assertThat(reminders()).isZero();
    }

    @Test
    void customersSeeTrackingAndAddressButNotTheShippingService() throws Exception {
        when(shiprocket.progress("SR" + sequence)).thenReturn(new ShiprocketService.Progress("OUT FOR DELIVERY", "AWB1",
                "Blue Dart", "Dec 30, 2026", List.of(
                Map.of("date", "2026-12-26 10:00:00", "activity", "Picked up by Shiprocket partner", "location", "Hyderabad"),
                Map.of("date", "2026-12-27 09:00:00", "activity", "Out for delivery", "location", "Kakinada"))));

        Response seen = post("/api/orders/" + order + "/refresh", buyer.token(), null);
        post("/api/orders/" + order + "/refresh", buyer.token(), null);

        verify(shiprocket, times(1)).progress(any());
        JsonNode view = seen.json();
        assertThat(view.get("status").asText()).isEqualTo("Out for Delivery");
        assertThat(view.get("trackingNumber").asText()).isEqualTo("AWB1");
        assertThat(view.get("expectedDate").asText()).isEqualTo("2026-12-30");
        assertThat(view.get("deliverTo").get("pincode").asText()).isEqualTo("533001");
        assertThat(view.get("events").findValuesAsText("place")).contains("Kakinada", "Hyderabad");
        assertThat(seen.body().toLowerCase(Locale.ROOT)).doesNotContain("shiprocket");
        assertThat(get("/api/orders", buyer.token()).body().toLowerCase(Locale.ROOT)).doesNotContain("shiprocket");
        assertThat(get("/api/orders/" + order + "/invoice", buyer.token()).json().get("invoiceUrl").asText()).endsWith("print-invoice");
        assertThat(jdbc.queryForObject("select count(*) from shop_notifications where kind = 'order' and user_id = ?",
                Integer.class, buyer.id())).isOne();
    }

    @Test
    void trackingKeepsWhatIsKnownWhenTheCourierDoesNotAnswerAndIsPrivate() throws Exception {
        when(shiprocket.progress(any())).thenThrow(new com.reevibes.ai.security.ApiException(HttpStatus.FAILED_DEPENDENCY, "Shiprocket is down"));
        assertThat(post("/api/orders/" + order + "/refresh", buyer.token(), null).json().get("status").asText()).isEqualTo("Shipped");
        assertThat(post("/api/orders/" + order + "/refresh", stranger.token(), null).status()).isEqualTo(404);
        assertThat(post("/api/orders/" + order + "/track-shiprocket", buyer.token(), null).status()).isEqualTo(403);
    }

    @Test
    void deliveryDateComesFromTheCourier() throws Exception {
        LocalDate arrival = LocalDate.now(ZoneId.of("Asia/Kolkata")).plusDays(4);
        when(shiprocket.deliveryTo("533101")).thenReturn(Optional.of(new ShiprocketService.Delivery(
                arrival.format(DateTimeFormatter.ofPattern("MMM dd, yyyy", Locale.ENGLISH)), 4)));
        when(shiprocket.deliveryTo("744301")).thenReturn(Optional.empty());

        JsonNode found = get("/api/delivery-estimate?pincode=533101", null).json();
        get("/api/delivery-estimate?pincode=533101", null);

        assertThat(found.get("date").asText()).isEqualTo(arrival.toString());
        verify(shiprocket, times(1)).deliveryTo("533101");
        assertThat(get("/api/delivery-estimate?pincode=744301", null).json().get("available").asBoolean()).isFalse();
        assertThat(get("/api/delivery-estimate?pincode=012345", null).status()).isEqualTo(400);
        when(shiprocket.deliveryTo("560001")).thenThrow(new com.reevibes.ai.security.ApiException(HttpStatus.FAILED_DEPENDENCY, "Shiprocket refused"));
        Response failed = get("/api/delivery-estimate?pincode=560001", null);
        assertThat(failed.status()).isEqualTo(424);
        assertThat(failed.body()).doesNotContain("Shiprocket");
    }

    @Test
    void returnsAreCheckedAgainstTheOrder() throws Exception {
        assertThat(returnOf("shirt", "M", 1, 0).status()).isEqualTo(409);
        delivered("2 hours");
        assertThat(returnOf("socks", "M", 1, 0).status()).isEqualTo(400);
        assertThat(returnOf("shirt", "M", 3, 0).status()).isEqualTo(409);

        Response opened = returnOf("shirt", "M", 1, 5000);

        // ₹1,800 was paid for ₹2,000 of clothes, so this ₹1,000 piece is worth ₹900.
        assertThat(opened.json().get("refundAmount").decimalValue()).as(opened.body()).isEqualByComparingTo("900");
        assertThat(opened.json().get("requestedAt").asText()).isNotBlank();
        assertThat(opened.body().toLowerCase(Locale.ROOT)).doesNotContain("shiprocket");
        assertThat(returnOf("shirt", "M", 1, 0).status()).isEqualTo(409);
        assertThat(post("/api/returns/" + opened.json().get("id").asText() + "/refresh", stranger.token(), null).status()).isEqualTo(404);
        assertThat(post("/api/returns/" + opened.json().get("id").asText() + "/refresh", buyer.token(), null).status()).isEqualTo(200);

        delivered("8 days");
        assertThat(returnOf("jeans", "L", 1, 0).status()).isEqualTo(409);
    }

    @Test
    void phonesAreRememberedPerCustomerAndForgottenOnSignOut() throws Exception {
        String token = "device-token-" + sequence + "-aaaaaaaaaaaaaaaa";
        assertThat(post("/api/push/devices", buyer.token(), Map.of("token", token)).status()).isEqualTo(200);
        post("/api/push/devices", stranger.token(), Map.of("token", token));
        assertThat(jdbc.queryForObject("select user_id from private.app_devices where token = ?", String.class, token)).isEqualTo(stranger.id());
        post("/api/push/devices/forget", buyer.token(), Map.of("token", token));
        assertThat(jdbc.queryForObject("select count(*) from private.app_devices where token = ?", Integer.class, token)).isOne();
        post("/api/push/devices/forget", stranger.token(), Map.of("token", token));
        assertThat(jdbc.queryForObject("select count(*) from private.app_devices where token = ?", Integer.class, token)).isZero();
        assertThat(post("/api/push/devices", buyer.token(), Map.of("token", "x")).status()).isEqualTo(400);
        assertThat(post("/api/push/devices", null, Map.of("token", token)).status()).isEqualTo(401);
    }

    private int reminders() {
        return jdbc.queryForObject("select count(*) from shop_notifications where kind = 'review' and user_id = ?", Integer.class, buyer.id());
    }

    private void delivered(String ago) {
        jdbc.update("update shop_orders set status = 'Delivered', delivery_date = now() - ?::interval where id = ?", ago, order);
    }

    private Response returnOf(String product, String size, int units, int amount) throws Exception {
        return post("/api/returns", buyer.token(), Map.of("orderId", order, "productId", product, "selectedSize", size,
                "qty", units, "reason", "Size", "refundAmount", amount, "customerName", "Asha"));
    }

    private Response review(Customer who, String product, int stars, String words, List<String> photos) throws Exception {
        return post("/api/reviews", who.token(), Map.of("productId", product, "rating", stars, "comment", words, "photos", photos));
    }

    private static String picture(int width, int height) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "png", bytes);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(bytes.toByteArray());
    }
}
