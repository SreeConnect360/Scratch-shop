package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.openhtmltopdf.outputdevice.helper.BaseRendererBuilder.FontStyle;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** The invoice of an order, as a page to look at and as a PDF to keep. */
@Service
public class InvoiceDocuments {

    private static final Logger log = LoggerFactory.getLogger(InvoiceDocuments.class);
    private static final String FONT = "Roboto";

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final CustomerOrderView view;
    private final byte[] regular = file("roboto-regular.ttf");
    private final byte[] bold = file("roboto-bold.ttf");
    private final String logo = "data:image/png;base64," + Base64.getEncoder().encodeToString(file("logo.png"));

    public InvoiceDocuments(JdbcTemplate jdbc, ObjectMapper json, CustomerOrderView view) {
        this.jdbc = jdbc;
        this.json = json;
        this.view = view;
    }

    public String page(ShopOrder order, List<Map<String, Object>> items) {
        return new Invoice(order, items, DeliveryAddress.of(order, json), view.of(order), store()).html(logo);
    }

    public byte[] pdf(ShopOrder order, List<Map<String, Object>> items) {
        ByteArrayOutputStream file = new ByteArrayOutputStream();
        try {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            builder.useFont(() -> new ByteArrayInputStream(regular), FONT, 400, FontStyle.NORMAL, true);
            builder.useFont(() -> new ByteArrayInputStream(bold), FONT, 700, FontStyle.NORMAL, true);
            builder.withProducer("ReeVibes");
            builder.withHtmlContent(page(order, items), null);
            builder.toStream(file);
            builder.run();
        } catch (IOException | RuntimeException e) {
            log.error("The invoice of order {} could not be made", order.getId(), e);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "The invoice could not be made. Please try again.");
        }
        return file.toByteArray();
    }

    private Invoice.Store store() {
        List<String> saved = jdbc.queryForList("SELECT value::text FROM public.shop_settings WHERE id = 'contact'", String.class);
        try {
            JsonNode contact = json.readTree(saved.isEmpty() ? "{}" : saved.get(0));
            return new Invoice.Store(contact.path("email").asText(""), contact.path("phone").asText(""), contact.path("address").asText(""));
        } catch (JsonProcessingException e) {
            log.warn("The store's contact details could not be read: {}", e.getOriginalMessage());
            return new Invoice.Store("", "", "");
        }
    }

    static byte[] file(String name) {
        try {
            return new ClassPathResource("invoice/" + name).getContentAsByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(name + " is missing", e);
        }
    }
}
