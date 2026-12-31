package com.reevibes.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.EmailOtp;
import com.reevibes.ai.repository.EmailOtpRepository;
import com.reevibes.ai.push.PushGateway;
import com.reevibes.ai.service.EmailService;
import com.reevibes.ai.service.GoogleIdentityService;
import com.reevibes.ai.service.RazorpayClient;
import com.reevibes.ai.service.ShiprocketService;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.http.HttpMethod;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/** One Spring context and one embedded Postgres, shared by all integration tests. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class ApiTestBase {

    protected static final String PASSWORD = "Str0ng!pass";
    private static final EmbeddedPostgres POSTGRES = startPostgres();
    private static boolean migrated;
    private static final AtomicInteger ADDRESSES = new AtomicInteger();
    protected String address;

    @Autowired protected MockMvc mvc;
    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected ObjectMapper json;
    @Autowired protected EmailOtpRepository otps;
    @MockBean protected EmailService emails;
    @MockBean protected ShiprocketService shiprocket;
    @MockBean protected RazorpayClient razorpay;
    @MockBean protected GoogleIdentityService google;
    @MockBean protected PushGateway pushGateway;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
    }

    /** Every test calls from its own network address, because attempts are counted per address. */
    @BeforeEach
    void moveToOwnAddress() {
        address = "10.0." + (ADDRESSES.incrementAndGet() / 250) + "." + (ADDRESSES.get() % 250 + 1);
    }

    @BeforeEach
    void migrateOnce() throws IOException {
        if (migrated) {
            return;
        }
        migrated = true;
        jdbc.execute(Files.readString(Path.of("src/test/resources/storefront-tables.sql")));
        jdbc.execute("grant usage on schema public to anon; grant all on all tables in schema public to anon");
        for (String file : new String[]{"20261225120000_auth_sessions.sql", "20261225130000_lock_down_tables.sql",
                "20261227120000_shop_notifications.sql", "20261227200000_reviews_tracking_app.sql",
                "20261228120000_security_hardening.sql", "20261231120000_refunds_wallet_offers.sql", "20261231180000_card_discount.sql"}) {
            jdbc.execute(Files.readString(Path.of("db/migrations", file)));
        }
    }

    protected Response call(HttpMethod method, String path, String token, Object body) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(method, path)
                .header("CF-Connecting-IP", address);
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        }
        MvcResult result = mvc.perform(request).andReturn();
        return new Response(result.getResponse().getStatus(), result.getResponse().getContentAsString());
    }

    protected Response post(String path, String token, Object body) throws Exception {
        return call(HttpMethod.POST, path, token, body);
    }

    protected Response get(String path, String token) throws Exception {
        return call(HttpMethod.GET, path, token, null);
    }

    protected String verifiedEmail(String email, String type) throws Exception {
        post("/api/auth/send-otp", null, Map.of("email", email, "type", type));
        EmailOtp otp = otps.findTopByEmailOrderByCreatedAtDesc(email).orElseThrow();
        return post("/api/auth/verify-otp", null, Map.of("email", email, "otp", otp.getOtp()))
                .json().get("verificationToken").asText();
    }

    protected Customer signUp(String email) throws Exception {
        Response response = post("/api/auth/signup", null, Map.of("name", "Test Person", "email", email,
                "password", PASSWORD, "verificationToken", verifiedEmail(email, "SIGNUP")));
        if (response.status() != 200) {
            throw new IllegalStateException(response.body());
        }
        return new Customer(response.json().get("user").get("userId").asText(), email,
                response.json().get("token").asText());
    }

    protected String adminToken(String email) throws Exception {
        signUp(email);
        jdbc.update("insert into admin_accounts (email, enabled) values (?, true)", email);
        return post("/api/auth/admin/signin", null, Map.of("email", email, "password", PASSWORD))
                .json().get("token").asText();
    }

    protected double balance(String userId) {
        return jdbc.queryForObject("select wallet_balance from customer_accounts where id = ?", Double.class, userId);
    }

    public record Customer(String id, String email, String token) {
    }

    public record Response(int status, String body) {
        public JsonNode json() throws IOException {
            return new ObjectMapper().readTree(body);
        }
    }

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.start();
        } catch (IOException e) {
            throw new IllegalStateException("Could not start the test database", e);
        }
    }
}
