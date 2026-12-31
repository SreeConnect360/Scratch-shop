package com.reevibes.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.reevibes.ai.model.ShopOrder;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;

class InvoiceAndShareUnitTest {

    private final ObjectMapper json = new ObjectMapper().registerModule(new JavaTimeModule());
    private final JdbcTemplate jdbc = Mockito.mock(JdbcTemplate.class);
    private final InvoiceDocuments invoices = new InvoiceDocuments(jdbc, json, new CustomerOrderView(json));

    private static ShopOrder order() {
        ShopOrder order = new ShopOrder();
        order.setId("ORD-104821");
        order.setOrderDate(LocalDateTime.of(2026, 12, 28, 14, 30));
        order.setStatus("Processing");
        order.setTotal(new BigDecimal("123406.50"));
        order.setAddress("Asha Rao, 12 Lake Road, Hyderabad, Telangana, 500001, Phone: 9000000000");
        order.setShipToJson("{\"name\":\"Asha <Rao> & Sons\",\"phone\":\"9000000000\",\"street\":\"12 Lake Road\",\"city\":\"Hyderabad\",\"state\":\"Telangana\",\"pincode\":\"500001\"}");
        order.setPaymentMethod("Razorpay");
        order.setPaymentDetail("UPI (asha@okaxis)");
        order.setPaymentStatus("Paid");
        order.setRazorpayPaymentId("pay_104821");
        order.setRazorpayAmountPaid(new BigDecimal("123406.50"));
        return order;
    }

    private static final List<Map<String, Object>> ITEMS = List.of(
            Map.of("name", "Red Printed Belted Dress", "house", "ReeVibes", "price", "₹1,899", "qty", 1, "selectedSize", "M"),
            Map.of("name", "White Crew-Neck T-Shirt", "house", "ReeVibes", "price", "₹60,754", "qty", 2, "sizeBreakdown", Map.of("L", 2)));

    @Test
    void theInvoiceIsAPdfWithEverythingAboutThePurchase() throws Exception {
        Mockito.when(jdbc.queryForList(anyString(), Mockito.<Class<String>>any())).thenReturn(List.of("{\"email\":\"help@example.com\",\"phone\":\"\",\"address\":\"1 Shop Street\"}"));

        byte[] file = invoices.pdf(order(), ITEMS);

        Files.write(Path.of("target", "invoice-check.pdf"), file);
        try (var document = Loader.loadPDF(file)) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("ORD-104821", "28 December 2026", "Asha <Rao> & Sons", "12 Lake Road", "Hyderabad, Telangana 500001",
                    "Red Printed Belted Dress", "Size M", "₹1,899", "₹1,21,508", "₹1,23,407", "−₹0.50", "₹1,23,406.50", "UPI (asha@okaxis)", "pay_104821",
                    "1 Shop Street · help@example.com · reevibes.com");
            assertThat(document.getNumberOfPages()).isOne();
        }
    }

    @Test
    void aCancelledOrderSaysWhereTheMoneyIs() {
        ShopOrder order = order();
        order.setStatus("Cancelled");
        order.setRefundStatus("Completed");
        order.setRefundAmount(new BigDecimal("599"));
        order.setRefundTo("ReeVibes Wallet");

        assertThat(invoices.page(order, ITEMS)).contains("This order was cancelled.", "₹599 was refunded to ReeVibes Wallet");
        assertThat(Invoice.rupees(new BigDecimal("100"))).isEqualTo("₹100");
    }

    @Test
    void theSharePictureHasTheProductAndTheStoresName(@TempDir Path folder) throws IOException {
        BufferedImage photo = new BufferedImage(900, 1200, BufferedImage.TYPE_INT_RGB);
        Graphics2D paint = photo.createGraphics();
        paint.setColor(Color.RED);
        paint.fillRect(0, 0, 900, 1200);
        paint.dispose();

        ShareImages images = new ShareImages();
        for (ShareImages.Shape shape : ShareImages.Shape.values()) {
            byte[] made = images.draw(photo, shape);
            Files.write(Path.of("target", "share-" + shape + ".jpg"), made);
            BufferedImage picture = ImageIO.read(new ByteArrayInputStream(made));
            assertThat(picture.getWidth()).isEqualTo(shape == ShareImages.Shape.WIDE ? 1200 : 1080);
            assertThat(new Color(picture.getRGB(picture.getWidth() - 50, 50)).getRed()).isGreaterThan(200);
            assertThat(new Color(picture.getRGB(picture.getWidth() - 50, 50)).getGreen()).isLessThan(60);
            assertThat(made.length).isLessThan(600_000);
        }
    }

    @Test
    void photosAreOnlyLoadedFromTheOpenInternet() {
        for (String inner : List.of("http://example.com/a.jpg", "https://127.0.0.1/a.jpg", "https://10.0.0.5/a", "https://169.254.169.254/latest", "https://[::1]/", "file:///etc/passwd")) {
            assertThatThrownBy(() -> ShareImages.requirePublic(URI.create(inner))).as(inner).isInstanceOf(IOException.class);
        }
        assertThatThrownBy(() -> ShareImages.read("not a picture".getBytes())).isInstanceOf(IOException.class);
    }

    @Test
    void webpPhotosCanBeRead() throws IOException {
        // The smallest valid WebP file: one dot.
        byte[] webp = java.util.Base64.getDecoder().decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA");
        assertThat(ShareImages.read(webp).getWidth()).isOne();
        assertThat(ImageIO.write(new BufferedImage(1, 1, BufferedImage.TYPE_INT_RGB), "png", new ByteArrayOutputStream())).isTrue();
    }
}
