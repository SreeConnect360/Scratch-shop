package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.Signatures;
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
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class RazorpayClient {

    /** Razorpay finishes some refunds later and reports that by webhook. */
    public record Refund(String id, boolean processed) {
    }

    /** Razorpay answered and said no, so asking again needs a new key. */
    public static class RefundRefused extends ApiException {
        public RefundRefused(String message) {
            super(HttpStatus.FAILED_DEPENDENCY, message);
        }

        /** The owner refunded it in Razorpay's own dashboard before. */
        public boolean isAlreadyRefunded() {
            return getMessage().toLowerCase(Locale.ROOT).contains("refunded already");
        }
    }

    private static final Logger log = LoggerFactory.getLogger(RazorpayClient.class);
    private static final Set<String> PAID_STATES = Set.of("authorized", "captured");
    private static final int CONNECT_TIMEOUT_MS = 10_000;
    private static final int READ_TIMEOUT_MS = 25_000;

    private final RestTemplate http;
    private final String keyId;
    private final String keySecret;

    public RazorpayClient(@Value("${razorpay.key.id}") String keyId,
                          @Value("${razorpay.key.secret}") String keySecret) {
        this.keyId = keyId;
        this.keySecret = keySecret;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT_MS);
        factory.setReadTimeout(READ_TIMEOUT_MS);
        this.http = new RestTemplate(factory);
    }

    RestTemplate http() {
        return http;
    }

    public HttpHeaders authHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBasicAuth(keyId, keySecret);
        return headers;
    }

    /** Opens a payment. Null when Razorpay cannot be reached or refuses. */
    public Map<?, ?> createOrder(Map<String, Object> order) {
        try {
            return http.postForObject("https://api.razorpay.com/v1/orders", new HttpEntity<>(order, authHeaders()), Map.class);
        } catch (RestClientException e) {
            log.error("Razorpay could not create an order", e);
            return null;
        }
    }

    public boolean signatureMatches(String orderId, String paymentId, String signature) {
        return Signatures.hmacMatches(keySecret, orderId + "|" + paymentId, signature);
    }

    /**
     * Confirms with Razorpay that this payment succeeded, belongs to this order and covers the amount.
     * Returns what it was paid with, for example "UPI (name@bank)".
     */
    public String requirePaid(String orderId, String paymentId, String signature, BigDecimal rupees) {
        if (!signatureMatches(orderId, paymentId, signature)) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment could not be verified.");
        }
        Map<?, ?> payment = fetchPayment(paymentId);
        if (!covers(payment, orderId, rupees)) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment does not match this order.");
        }
        return describe(payment);
    }

    /** What a payment was made with. Null when Razorpay does not say or cannot be reached. */
    public String paidWith(String paymentId) {
        try {
            return describe(fetchPayment(paymentId));
        } catch (ApiException e) {
            return null;
        }
    }

    static String describe(Map<?, ?> payment) {
        String method = text(payment, "method");
        if (method == null) {
            return null;
        }
        return switch (method) {
            case "upi" -> withDetail("UPI", text(payment, "vpa") != null ? text(payment, "vpa")
                    : payment.get("upi") instanceof Map<?, ?> upi ? text(upi, "vpa") : null);
            case "card" -> payment.get("card") instanceof Map<?, ?> card ? describeCard(card) : "Card";
            case "netbanking" -> withDetail("Net banking", text(payment, "bank"));
            case "wallet" -> withDetail("Payment app", text(payment, "wallet"));
            case "emi", "cardless_emi" -> "EMI";
            case "paylater" -> withDetail("Pay later", text(payment, "wallet"));
            default -> "Bank account";
        };
    }

    private static String describeCard(Map<?, ?> card) {
        String kind = text(card, "type") == null ? "Card" : text(card, "type").equals("credit") ? "Credit card"
                : text(card, "type").equals("debit") ? "Debit card" : "Card";
        String ending = text(card, "last4") == null ? null : "ending " + text(card, "last4");
        return withDetail(kind, Stream.of(text(card, "network"), ending).filter(Objects::nonNull)
                .collect(Collectors.joining(" ")));
    }

    private static String withDetail(String kind, String detail) {
        return detail == null || detail.isBlank() ? kind : kind + " (" + detail + ")";
    }

    private static String text(Map<?, ?> values, String key) {
        Object value = values == null ? null : values.get(key);
        return value == null || value.toString().isBlank() ? null : value.toString().trim();
    }

    /** "pending", "processed" or "failed". Null when Razorpay cannot be reached. */
    public String refundState(String paymentId, String refundId) {
        try {
            Map<?, ?> refund = http.exchange("https://api.razorpay.com/v1/payments/{payment}/refunds/{refund}", HttpMethod.GET,
                    new HttpEntity<>(authHeaders()), Map.class, paymentId, refundId).getBody();
            return text(refund, "status");
        } catch (RestClientException e) {
            log.warn("Razorpay did not say how refund {} is going: {}", refundId, e.getMessage());
            return null;
        }
    }

    /**
     * Sends money back to the card or account that paid. Razorpay makes one refund per key, so repeating a
     * request that timed out is safe.
     */
    public Refund refund(String paymentId, BigDecimal rupees, String key, Map<String, String> notes) {
        HttpHeaders headers = authHeaders();
        headers.set("X-Refund-Idempotency", key);
        long paise = rupees.movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
        try {
            Map<?, ?> reply = http.exchange("https://api.razorpay.com/v1/payments/{id}/refund", HttpMethod.POST,
                    new HttpEntity<>(Map.of("amount", paise, "notes", notes), headers), Map.class, paymentId).getBody();
            if (reply == null || reply.get("id") == null) {
                throw new ApiException(HttpStatus.FAILED_DEPENDENCY, "Razorpay did not confirm the refund.");
            }
            return new Refund(String.valueOf(reply.get("id")), "processed".equals(reply.get("status")));
        } catch (RestClientResponseException e) {
            log.error("Razorpay refused to refund payment {}: {}", paymentId, e.getResponseBodyAsString());
            if (e.getStatusCode().value() == HttpStatus.BAD_REQUEST.value()) {
                throw new RefundRefused("Razorpay refused the refund: " + reasonIn(e));
            }
            throw new ApiException(HttpStatus.FAILED_DEPENDENCY,
                    "Razorpay has a problem right now. Try again; the money will not be sent twice.");
        } catch (RestClientException e) {
            log.error("Razorpay could not be reached to refund payment {}", paymentId, e);
            throw new ApiException(HttpStatus.FAILED_DEPENDENCY,
                    "Razorpay could not be reached. Try again; the money will not be sent twice.");
        }
    }

    private static String reasonIn(RestClientResponseException e) {
        Map<?, ?> body = e.getResponseBodyAs(Map.class);
        return body != null && body.get("error") instanceof Map<?, ?> error && error.get("description") != null
                ? error.get("description").toString() : "no reason was given.";
    }

    static boolean covers(Map<?, ?> payment, String orderId, BigDecimal rupees) {
        if (payment == null || !(payment.get("amount") instanceof Number paise)) {
            return false;
        }
        long expected = rupees.movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
        return orderId.equals(payment.get("order_id"))
                && PAID_STATES.contains(String.valueOf(payment.get("status")))
                && "INR".equals(payment.get("currency"))
                && paise.longValue() >= expected;
    }

    private Map<?, ?> fetchPayment(String paymentId) {
        try {
            return http.exchange("https://api.razorpay.com/v1/payments/{id}?expand[]=card", HttpMethod.GET,
                    new HttpEntity<>(authHeaders()), Map.class, paymentId).getBody();
        } catch (RestClientException e) {
            log.error("Could not confirm payment {} with Razorpay", paymentId, e);
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Your payment could not be confirmed yet. Please contact support with payment id " + paymentId);
        }
    }
}
