package com.reevibes.ai.security;

import com.reevibes.ai.security.AccessPolicy.Access;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SecurityUnitTest {

    @Test
    void unlistedEndpointsAreAdminOnly() {
        assertThat(AccessPolicy.of("GET", "/api/something-new")).isEqualTo(Access.ADMIN);
        assertThat(AccessPolicy.of("POST", "/api/webhooks/razorpay/simulate")).isEqualTo(Access.ADMIN);
        assertThat(AccessPolicy.of("DELETE", "/api/webhooks/razorpay")).isEqualTo(Access.ADMIN);
        assertThat(AccessPolicy.of("HEAD", "/health")).isEqualTo(Access.PUBLIC);
    }

    @Test
    void blankSecretsNeverMatch() {
        assertThat(Signatures.secretMatches("", "")).isFalse();
        assertThat(Signatures.secretMatches(null, "x")).isFalse();
        assertThat(Signatures.hmacMatches("", "data", "sig")).isFalse();
        assertThat(Signatures.secretMatches("token", " token ")).isTrue();
    }

    @Test
    void limiterOpensAgainAfterThePeriod() {
        Instant start = Instant.parse("2026-01-01T00:00:00Z");
        Instant[] now = {start};
        Clock clock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return now[0]; }
        };
        AttemptLimiter limiter = new AttemptLimiter(clock);
        limiter.check("k", 1, Duration.ofMinutes(1));
        assertThatThrownBy(() -> limiter.check("k", 1, Duration.ofMinutes(1))).isInstanceOf(ApiException.class);

        now[0] = start.plusSeconds(60);
        limiter.check("k", 1, Duration.ofMinutes(1));
    }

    @Test
    void missingSettingsAreNamed() {
        MockEnvironment environment = new MockEnvironment();
        RequiredSettings.REQUIRED.forEach(name -> environment.setProperty(name, "set"));
        environment.setProperty("DB_PASSWORD", " ");

        assertThat(RequiredSettings.missing(environment)).containsExactly("DB_PASSWORD");
    }
}
