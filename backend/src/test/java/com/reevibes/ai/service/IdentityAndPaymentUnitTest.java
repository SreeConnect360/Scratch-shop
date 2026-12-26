package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class IdentityAndPaymentUnitTest {

    private static final BigDecimal PRICE = new BigDecimal("499.50");

    @Test
    void paymentMustMatchOrderStateAndAmount() {
        assertThat(RazorpayClient.covers(payment("order_1", "captured", 49950), "order_1", PRICE)).isTrue();
        assertThat(RazorpayClient.covers(payment("order_2", "captured", 49950), "order_1", PRICE)).isFalse();
        assertThat(RazorpayClient.covers(payment("order_1", "failed", 49950), "order_1", PRICE)).isFalse();
        assertThat(RazorpayClient.covers(payment("order_1", "captured", 100), "order_1", PRICE)).isFalse();
        assertThat(RazorpayClient.covers(null, "order_1", PRICE)).isFalse();
    }

    @Test
    void onlyALinkedGoogleIdentityIsTrusted() {
        Map<String, Object> google = Map.of("identities", List.of(Map.of("provider", "google",
                "identity_data", Map.of("email", "Me@Example.com", "full_name", "Me"))));
        Map<String, Object> password = Map.of("email", "victim@example.com", "identities",
                List.of(Map.of("provider", "email", "identity_data", Map.of("email", "victim@example.com"))));

        assertThat(GoogleIdentityService.googleIdentityOf(google).email()).isEqualTo("me@example.com");
        assertThatThrownBy(() -> GoogleIdentityService.googleIdentityOf(password)).isInstanceOf(ApiException.class);
    }

    private static Map<String, Object> payment(String order, String status, int paise) {
        return Map.of("order_id", order, "status", status, "amount", paise, "currency", "INR");
    }
}
