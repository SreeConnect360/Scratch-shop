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
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;
import java.util.Set;

@Service
public class RazorpayClient {

    private static final Logger log = LoggerFactory.getLogger(RazorpayClient.class);
    private static final Set<String> PAID_STATES = Set.of("authorized", "captured");

    private final RestTemplate http = new RestTemplate();
    private final String keyId;
    private final String keySecret;

    public RazorpayClient(@Value("${razorpay.key.id}") String keyId,
                          @Value("${razorpay.key.secret}") String keySecret) {
        this.keyId = keyId;
        this.keySecret = keySecret;
    }

    public HttpHeaders authHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBasicAuth(keyId, keySecret);
        return headers;
    }

    public boolean signatureMatches(String orderId, String paymentId, String signature) {
        return Signatures.hmacMatches(keySecret, orderId + "|" + paymentId, signature);
    }

    /** Confirms with Razorpay that this payment succeeded, belongs to this order and covers the amount. */
    public void requirePaid(String orderId, String paymentId, String signature, BigDecimal rupees) {
        if (!signatureMatches(orderId, paymentId, signature)) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment could not be verified.");
        }
        Map<?, ?> payment = fetchPayment(paymentId);
        if (!covers(payment, orderId, rupees)) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment does not match this order.");
        }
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
            return http.exchange("https://api.razorpay.com/v1/payments/{id}", HttpMethod.GET,
                    new HttpEntity<>(authHeaders()), Map.class, paymentId).getBody();
        } catch (RestClientException e) {
            log.error("Could not confirm payment {} with Razorpay", paymentId, e);
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Your payment could not be confirmed yet. Please contact support with payment id " + paymentId);
        }
    }
}
