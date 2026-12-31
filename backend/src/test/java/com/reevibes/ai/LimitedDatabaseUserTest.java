package com.reevibes.ai;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.core.env.Environment;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Starts the real server as it runs in production: with the database user that cannot change tables. */
class LimitedDatabaseUserTest extends ApiTestBase {

    @Autowired private Environment environment;

    @Test
    void theWholeServerWorksWithoutTheDatabaseAdministrator() throws Exception {
        Customer customer = signUp("limited@example.com");
        String admin = adminToken("limited-admin@example.com");
        jdbc.execute("alter role reevibes_server login");

        try (var server = (ServletWebServerApplicationContext) new SpringApplicationBuilder(AiServiceApplication.class)
                .profiles("test").run("--server.port=0", "--spring.jpa.hibernate.ddl-auto=none", "--spring.jmx.enabled=false",
                        "--spring.datasource.username=reevibes_server",
                        "--spring.datasource.url=" + environment.getProperty("spring.datasource.url"))) {
            String base = "http://localhost:" + server.getWebServer().getPort();
            for (String path : List.of("/health", "/api/products", "/api/coupons", "/api/reviews", "/api/homepage-layout", "/api/push/key")) {
                assertThat(send(base + path, null, null)).as(path).isEqualTo(200);
            }
            for (String path : List.of("/api/auth/me", "/api/orders", "/api/returns", "/api/reviews/mine")) {
                assertThat(send(base + path, customer.token(), null)).as(path).isEqualTo(200);
            }
            assertThat(send(base + "/api/customers", admin, null)).isEqualTo(200);
            assertThat(send(base + "/api/push/audience", admin, null)).isEqualTo(200);
            assertThat(send(base + "/api/wallet/topup/confirm", customer.token(), Map.of("razorpay_order_id", "order_none"))).isEqualTo(404);
            assertThat(send(base + "/api/auth/send-otp", null, Map.of("email", "limited-new@example.com", "type", "SIGNUP"))).isEqualTo(200);
            assertThat(send(base + "/api/auth/signin", null, Map.of("email", customer.email(), "password", PASSWORD))).isEqualTo(200);
            assertThat(send(base + "/api/ai/chat", customer.token(), Map.of("message", "show cart"))).isEqualTo(200);
            assertThat(send(base + "/api/coupons", admin, Map.of("code", "LIMITED", "discount", 5, "type", "percentage",
                    "expiryDate", "unlimited", "usageLimit", -1, "userEligibility", "All"))).isEqualTo(200);
        }
        assertThat(jdbc.queryForObject("select count(*) from private.admin_log where admin_email = 'limited-admin@example.com' "
                + "and target = '/api/coupons'", Integer.class)).isEqualTo(1);
    }

    private int send(String url, String token, Object body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).header("Content-Type", "application/json");
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        }
        return HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString()).statusCode();
    }
}
