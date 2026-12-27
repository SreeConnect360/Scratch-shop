package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Talks to Shiprocket. Every method either returns what Shiprocket said or throws an ApiException that tells
 * the store owner why it failed; it never fills gaps with example data.
 */
@Service
public class ShiprocketService {

    /** Weight in kilograms, sides in centimetres. */
    public record Parcel(double weight, double length, double breadth, double height) {
        public static final Parcel DEFAULT = new Parcel(0.5, 10, 10, 10);

        public Parcel {
            if (!(weight > 0 && length > 0 && breadth > 0 && height > 0)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "The parcel weight and size must be above zero.");
            }
        }
    }

    public record Registration(String orderId, String shipmentId) {
    }

    /** The courier Shiprocket recommends for a pincode. The arrival text is null when only the days are known. */
    public record Delivery(String arrival, Integer days) {
    }

    /** Fields are null until Shiprocket knows them. */
    public record Progress(String status, String awb, String courier, String estimatedDelivery, List<?> scans) {
    }

    private static final Logger log = LoggerFactory.getLogger(ShiprocketService.class);
    private static final String BASE_URL = "https://apiv2.shiprocket.in/v1/external";
    /** Tokens last ten days. */
    private static final Duration TOKEN_LIFETIME = Duration.ofDays(9);
    private static final Duration WAREHOUSE_LIFETIME = Duration.ofHours(6);
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(25);
    /** 502 and 503 can be replaced by the host's own error page, which would hide the message. */
    private static final HttpStatus UPSTREAM_FAILED = HttpStatus.FAILED_DEPENDENCY;

    private final RestTemplate http;
    private final ObjectMapper json;
    private final String email;
    private final String password;
    private final String warehouseNickname;
    private String token;
    private Instant tokenExpiry = Instant.EPOCH;
    private String warehousePincode;
    private Instant warehouseExpiry = Instant.EPOCH;

    public ShiprocketService(ObjectMapper json,
                             @Value("${shiprocket.email}") String email,
                             @Value("${shiprocket.password}") String password,
                             @Value("${shiprocket.pickup.location:warehouse}") String warehouseNickname) {
        this.json = json;
        this.email = email;
        this.password = password;
        this.warehouseNickname = warehouseNickname;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) CONNECT_TIMEOUT.toMillis());
        factory.setReadTimeout((int) READ_TIMEOUT.toMillis());
        this.http = new RestTemplate(factory);
    }

    RestTemplate http() {
        return http;
    }

    /** Puts the order under "New" in Shiprocket, where the owner chooses a courier. */
    public Registration createOrder(ShopOrder order, String reference, List<Map<String, Object>> items,
                                    DeliveryAddress to, String customerEmail, Parcel parcel) {
        Map<String, Object> body = ShiprocketPayloads.order(order, reference, items, to, customerEmail, parcel,
                text(warehouse().get("pickup_location")));
        return registration(send(HttpMethod.POST, "/orders/create/adhoc", body));
    }

    /** Puts the return under "Return Orders", where the owner books the pickup. */
    public Registration createReturn(ReturnRequest request, String reference, DeliveryAddress from,
                                     String customerEmail, Parcel parcel) {
        return registration(send(HttpMethod.POST, "/orders/create/return",
                ShiprocketPayloads.customerReturn(request, reference, from, customerEmail, warehouse(), parcel)));
    }

    public void cancelOrder(String shiprocketOrderId) {
        send(HttpMethod.POST, "/orders/cancel", Map.of("ids", List.of(shiprocketOrderId)));
    }

    /** Where the parcel is now, from the order itself and, once a courier has it, from its tracking page. */
    public Progress progress(String shiprocketOrderId) {
        Map<?, ?> order = map(send(HttpMethod.GET, "/orders/show/" + shiprocketOrderId, null).get("data"));
        Map<?, ?> shipment = firstMap(order.get("shipments"));
        String awb = firstText(shipment.get("awb"), shipment.get("awb_code"), map(order.get("awb_data")).get("awb"),
                order.get("awb_code"));
        String courier = firstText(shipment.get("courier"), shipment.get("courier_name"), order.get("courier_name"));
        String eta = firstText(shipment.get("etd"), order.get("etd"));
        String status = text(order.get("status"));
        if (awb == null) {
            return new Progress(status, null, courier, eta, List.of());
        }
        Map<?, ?> tracking = map(send(HttpMethod.GET, "/courier/track/awb/" + awb, null).get("tracking_data"));
        Map<?, ?> track = firstMap(tracking.get("shipment_track"));
        List<?> scans = tracking.get("shipment_track_activities") instanceof List<?> list ? list : List.of();
        return new Progress(firstText(track.get("current_status"), status), awb,
                firstText(track.get("courier_name"), courier),
                firstText(tracking.get("etd"), track.get("edd"), eta), scans);
    }

    /** How soon a parcel from the warehouse reaches a pincode. Empty when no courier goes there. */
    public Optional<Delivery> deliveryTo(String pincode) {
        String path = "/courier/serviceability/?pickup_postcode=" + warehousePincode() + "&delivery_postcode=" + pincode
                + "&weight=" + Parcel.DEFAULT.weight() + "&cod=0";
        Map<String, Object> reply;
        try {
            reply = request(HttpMethod.GET, path, null);
        } catch (HttpClientErrorException.NotFound | HttpClientErrorException.UnprocessableEntity noCourier) {
            return Optional.empty();
        } catch (RestClientException e) {
            throw explain("/courier/serviceability", e);
        }
        Map<?, ?> data = map(reply.get("data"));
        List<Map<String, Object>> couriers = data.get("available_courier_companies") instanceof List<?> found
                ? found.stream().filter(Map.class::isInstance).map(ShiprocketService::map).toList() : List.of();
        String recommended = firstText(data.get("recommended_courier_company_id"),
                data.get("shiprocket_recommended_courier_id"));
        return couriers.stream()
                .filter(courier -> recommended != null && recommended.equals(text(courier.get("courier_company_id"))))
                .findFirst().or(() -> couriers.stream().findFirst())
                .map(courier -> new Delivery(text(courier.get("etd")), wholeNumber(courier.get("estimated_delivery_days"))));
    }

    private synchronized String warehousePincode() {
        if (warehousePincode == null || Instant.now().isAfter(warehouseExpiry)) {
            String found = text(warehouse().get("pin_code"));
            if (found == null) {
                throw failed("The pickup address in Shiprocket has no pincode.");
            }
            warehousePincode = found;
            warehouseExpiry = Instant.now().plus(WAREHOUSE_LIFETIME);
        }
        return warehousePincode;
    }

    public String labelUrl(String shipmentId) {
        Map<?, ?> reply = send(HttpMethod.POST, "/courier/generate/label", Map.of("shipment_id", List.of(shipmentId)));
        return documentUrl(reply, "label_url", "The label is ready only after you choose a courier in Shiprocket.");
    }

    public String invoiceUrl(String shiprocketOrderId) {
        Map<?, ?> reply = send(HttpMethod.POST, "/orders/print/invoice", Map.of("ids", List.of(shiprocketOrderId)));
        return documentUrl(reply, "invoice_url", "Shiprocket has not made an invoice for this order yet.");
    }

    /** The warehouse saved in Shiprocket is the only copy of that address. */
    private Map<String, Object> warehouse() {
        Object list = map(send(HttpMethod.GET, "/settings/company/pickup", null).get("data")).get("shipping_address");
        List<Map<String, Object>> addresses = list instanceof List<?> found
                ? found.stream().filter(Map.class::isInstance).map(ShiprocketService::map).toList() : List.of();
        return addresses.stream()
                .filter(address -> warehouseNickname.equalsIgnoreCase(text(address.get("pickup_location"))))
                .findFirst().or(() -> addresses.stream().findFirst())
                .orElseThrow(() -> failed("Add a pickup address in Shiprocket under Settings first."));
    }

    private Registration registration(Map<String, Object> reply) {
        Map<?, ?> source = reply.get("order_id") == null ? map(reply.get("payload")) : reply;
        String orderId = text(source.get("order_id"));
        if (orderId == null) {
            throw failed("Shiprocket did not accept it: " + reasonIn(reply));
        }
        return new Registration(orderId, text(source.get("shipment_id")));
    }

    private Map<String, Object> send(HttpMethod method, String path, Object body) {
        try {
            return request(method, path, body);
        } catch (RestClientException e) {
            throw explain(path, e);
        }
    }

    /** Signs in again once when the token ran out. */
    private Map<String, Object> request(HttpMethod method, String path, Object body) {
        try {
            return exchange(method, path, body, token(false));
        } catch (HttpClientErrorException.Unauthorized expired) {
            return exchange(method, path, body, token(true));
        }
    }

    private Map<String, Object> exchange(HttpMethod method, String path, Object body, String bearer) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (bearer != null) headers.setBearerAuth(bearer);
        return map(http.exchange(BASE_URL + path, method, new HttpEntity<>(body, headers), Map.class).getBody());
    }

    private synchronized String token(boolean renew) {
        if (!renew && token != null && Instant.now().isBefore(tokenExpiry)) {
            return token;
        }
        try {
            token = text(exchange(HttpMethod.POST, "/auth/login",
                    Map.of("email", email, "password", password), null).get("token"));
        } catch (RestClientResponseException e) {
            log.error("Shiprocket refused the sign-in with status {}", e.getStatusCode());
            token = null;
        }
        if (token == null) {
            throw failed("Shiprocket refused the store's sign-in. SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD on Render "
                    + "must belong to an API user created in Shiprocket under Settings > API.");
        }
        tokenExpiry = Instant.now().plus(TOKEN_LIFETIME);
        return token;
    }

    private ApiException explain(String path, RestClientException error) {
        if (error instanceof RestClientResponseException refused) {
            log.error("Shiprocket refused {} with status {}", path, refused.getStatusCode());
            return failed("Shiprocket did not accept it: " + reasonIn(parse(refused.getResponseBodyAsString())));
        }
        log.error("Shiprocket could not be reached for {}", path, error);
        return failed("Shiprocket could not be reached. Please try again in a minute.");
    }

    private Map<String, Object> parse(String body) {
        try {
            return map(json.readValue(body, Object.class));
        } catch (JsonProcessingException e) {
            return Map.of();
        }
    }

    /** Joins the main message with the messages for each field. */
    private static String reasonIn(Map<String, Object> reply) {
        Set<String> reasons = new LinkedHashSet<>();
        if (text(reply.get("message")) != null) reasons.add(text(reply.get("message")));
        map(reply.get("errors")).values().forEach(value -> {
            if (value instanceof List<?> list) list.forEach(entry -> reasons.add(String.valueOf(entry)));
            else reasons.add(String.valueOf(value));
        });
        return reasons.isEmpty() ? "no reason was given." : String.join(" ", reasons);
    }

    private static String documentUrl(Map<?, ?> reply, String key, String notReady) {
        String url = text(reply.get(key));
        if (url == null || !url.startsWith("http")) {
            throw new ApiException(HttpStatus.CONFLICT, notReady);
        }
        return url;
    }

    private static ApiException failed(String message) {
        return new ApiException(UPSTREAM_FAILED, message);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> found ? (Map<String, Object>) found : Map.of();
    }

    private static Map<String, Object> firstMap(Object value) {
        return value instanceof List<?> list ? list.isEmpty() ? Map.of() : map(list.get(0)) : map(value);
    }

    private static String firstText(Object... values) {
        for (Object value : values) {
            String found = text(value);
            if (found != null) return found;
        }
        return null;
    }

    private static Integer wholeNumber(Object value) {
        try {
            return text(value) == null ? null : (int) Math.ceil(Double.parseDouble(text(value)));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String text(Object value) {
        String found = value == null ? "" : value.toString().trim();
        return found.isEmpty() || "null".equalsIgnoreCase(found) ? null : found;
    }
}
