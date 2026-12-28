package com.reevibes.ai;

import com.reevibes.ai.model.EmailOtp;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

/** The protections added on top of sign-in and ownership: limits, headers, privacy of answers, and the admin log. */
class SecurityHardeningTest extends ApiTestBase {

    @Autowired private PlatformTransactionManager transactions;

    @Test
    void askingForACodeNeverTellsWhetherAnAccountExists() throws Exception {
        signUp("known@example.com");

        Response known = post("/api/auth/forgot-password", null, Map.of("email", "known@example.com"));
        Response unknown = post("/api/auth/forgot-password", null, Map.of("email", "stranger@example.com"));
        assertThat(unknown).isEqualTo(known);
        assertThat(known.status()).isEqualTo(200);
        // One for signing up, one for the reset.
        verify(emails, timeout(3000).times(2)).sendOtpEmail(eq("known@example.com"), any());
        verify(emails, never()).sendOtpEmail(eq("stranger@example.com"), any());

        Map<String, String> wrong = Map.of("email", "known@example.com", "otp", "abcdef");
        Response wrongForKnown = post("/api/auth/verify-otp", null, wrong);
        assertThat(post("/api/auth/verify-otp", null, Map.of("email", "stranger@example.com", "otp", "none")))
                .isEqualTo(wrongForKnown);
        assertThat(post("/api/auth/verify-otp", null, Map.of("email", "never-asked@example.com", "otp", "123456")))
                .isEqualTo(wrongForKnown);
    }

    @Test
    void signingUpAgainLooksTheSameAndEmailsTheOwnerInstead() throws Exception {
        signUp("again@example.com");

        Response again = post("/api/auth/send-otp", null, Map.of("email", "again@example.com", "type", "SIGNUP"));
        Response fresh = post("/api/auth/send-otp", null, Map.of("email", "fresh@example.com", "type", "SIGNUP"));

        assertThat(again).isEqualTo(fresh);
        verify(emails, timeout(3000)).sendAlreadyRegisteredEmail("again@example.com");
        assertThat(otps.findTopByEmailOrderByCreatedAtDesc("again@example.com").orElseThrow().getOtp()).isEqualTo("none");
    }

    @Test
    void aCodeStopsWorkingAfterFiveWrongTries() throws Exception {
        post("/api/auth/send-otp", null, Map.of("email", "tries@example.com", "type", "SIGNUP"));
        EmailOtp code = otps.findTopByEmailOrderByCreatedAtDesc("tries@example.com").orElseThrow();
        for (int i = 0; i < 5; i++) {
            post("/api/auth/verify-otp", null, Map.of("email", "tries@example.com", "otp", "wrong!"));
        }

        assertThat(post("/api/auth/verify-otp", null, Map.of("email", "tries@example.com", "otp", code.getOtp())).status())
                .isEqualTo(400);
    }

    @Test
    void oneAddressCannotTryManyAccounts() throws Exception {
        int last = 0;
        for (int i = 0; i < 21; i++) {
            last = post("/api/auth/admin/signin", null, Map.of("email", "a" + i + "@example.com", "password", "x")).status();
        }
        assertThat(last).isEqualTo(429);
        assertThat(post("//api/auth/admin/signin", null, Map.of("email", "b@example.com", "password", "x")).status())
                .isIn(400, 404, 429);

        address = "2001:db8::1";
        assertThat(post("/api/auth/admin/signin", null, Map.of("email", "c@example.com", "password", "x")).status())
                .isEqualTo(401);
    }

    @Test
    void onlyTheShopMayCallFromABrowser() throws Exception {
        assertThat(preflight("https://reevibes.com").getHeader("Access-Control-Allow-Origin")).isEqualTo("https://reevibes.com");
        String admin = "https://adminsree.reevibes.com";
        assertThat(preflight(admin).getHeader("Access-Control-Allow-Origin")).isEqualTo(admin);
        assertThat(preflight("https://evil.example").getStatus()).isEqualTo(403);
        assertThat(preflight("https://reevibes.com.evil.example").getStatus()).isEqualTo(403);
    }

    @Test
    void everyAnswerCarriesTheBrowserProtections() throws Exception {
        MockHttpServletResponse answer = mvc.perform(MockMvcRequestBuilders.get("/api/orders")
                .header("Authorization", "Bearer nothing")).andReturn().getResponse();

        assertThat(answer.getStatus()).isEqualTo(401);
        assertThat(answer.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(answer.getHeader("X-Frame-Options")).isEqualTo("DENY");
        assertThat(answer.getHeader("Strict-Transport-Security")).isNotBlank();
        assertThat(answer.getHeader("Cache-Control")).isEqualTo("no-store");
    }

    @Test
    void oversizedRequestsAreRefused() throws Exception {
        assertThat(mvc.perform(MockMvcRequestBuilders.post("/api/ai/chat").contentType(MediaType.APPLICATION_JSON)
                .content(new byte[2_000_001])).andReturn().getResponse().getStatus()).isEqualTo(413);
        assertThat(post("/api/ai/chat", null, Map.of("message", "x".repeat(501))).status()).isEqualTo(400);
    }

    @Test
    void draftsAndSwitchedOffCouponsStayWithTheAdmin() throws Exception {
        String admin = adminToken("drafts-admin@example.com");
        jdbc.update("insert into homepage_layout (id, layout_json) values ('draft', '{\"a\":1}') on conflict (id) do nothing");
        jdbc.update("insert into homepage_layout (id, layout_json) values ('published', '{\"a\":1}') on conflict (id) do nothing");
        jdbc.update("insert into shop_coupons (code, discount, type, expiry_date, usage_limit, user_eligibility, active, used_count) "
                + "values ('SECRET-OFF', 10, 'percentage', 'unlimited', -1, 'All', false, 0)");

        assertThat(get("/api/homepage-layout", null).body()).doesNotContain("\"draft\"").contains("published");
        assertThat(get("/api/homepage-layout", admin).body()).contains("\"draft\"");
        assertThat(get("/api/coupons", null).body()).doesNotContain("SECRET-OFF");
        assertThat(get("/api/coupons", admin).body()).contains("SECRET-OFF");
        String drafts = "select count(*) from homepage_layout where id = 'draft'";
        String coupons = "select count(*) from shop_coupons where code = 'SECRET-OFF'";
        assertThat(as("anon", null, () -> number(drafts) + number(coupons))).isZero();
        assertThat(as("anon", admin, () -> number(drafts) + number(coupons))).isEqualTo(2);
    }

    @Test
    void aReturnPhotoIsOnlyForItsOwnerAndTheStore() throws Exception {
        Customer owner = signUp("photo-owner@example.com");
        Customer other = signUp("photo-other@example.com");
        UUID photo = UUID.randomUUID();
        jdbc.update("insert into private.customer_photos (id, owner_id, bytes) values (?, ?, ?)", photo, owner.id(), new byte[]{1});
        String path = "/api/photos/" + photo;

        assertThat(get(path, null).status()).isEqualTo(404);
        assertThat(get(path, other.token()).status()).isEqualTo(404);
        assertThat(get(path, owner.token()).status()).isEqualTo(200);
        assertThat(get(path, adminToken("photo-admin@example.com")).status()).isEqualTo(200);

        jdbc.update("insert into product_reviews (id, product_id, user_id, user_name, review_date, rating, comment, status, images) "
                + "values ('rev-photo', 'p-photo', ?, 'Owner', '2026-12-28', 5, 'Nice', 'Approved', ?)", owner.id(), path);
        assertThat(get(path, null).status()).isEqualTo(200);
    }

    @Test
    void removingAnAdminEndsTheSessionEverywhere() throws Exception {
        String admin = adminToken("former-admin@example.com");
        assertThat(get("/api/vendors", admin).status()).isEqualTo(200);

        jdbc.update("update admin_accounts set enabled = false where email = 'former-admin@example.com'");

        assertThat(get("/api/vendors", admin).status()).isEqualTo(401);
        // Only the person's own account is left to them.
        assertThat(as("anon", admin, () -> number("select count(*) from customer_accounts"))).isEqualTo(1);
    }

    @Test
    void adminActionsAreLogged() throws Exception {
        String admin = adminToken("logged@example.com");
        post("/api/auth/admin/signin", null, Map.of("email", "logged@example.com", "password", "wrong"));
        post("/api/coupons", admin, Map.of("code", "LOGGED", "discount", 5, "type", "percentage",
                "expiryDate", "unlimited", "usageLimit", -1, "userEligibility", "All"));
        as("anon", admin, () -> jdbc.update("update shop_coupons set discount = 6 where code = 'LOGGED'"));

        List<String> actions = jdbc.queryForList("select action || ' ' || coalesce(target, '') from private.admin_log "
                + "where admin_email = 'logged@example.com' order by id", String.class);
        assertThat(actions).containsExactly("SIGN-IN ", "SIGN-IN REFUSED ", "POST /api/coupons", "UPDATE shop_coupons LOGGED");
        assertThatThrownBy(() -> as("anon", admin, () -> number("select count(*) from private.admin_log")))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void theServersDatabaseUserWorksWithRowsButCannotChangeTables() {
        int all = number("select count(*) from customer_accounts");
        assertThat(as("reevibes_server", null, () -> number("select count(*) from customer_accounts"))).isEqualTo(all);
        assertThat(as("reevibes_server", null, () -> number("select count(*) from private.customer_photos"))).isNotNegative();
        assertThat(as("reevibes_server", null, () -> jdbc.update("insert into users (name, email, password_hash) "
                + "values ('S', 'server-user@example.com', 'x')"))).isEqualTo(1);
        for (String change : List.of("drop table shop_coupons", "alter table users add column x text",
                "create table public.mine (id int)", "create role intruder")) {
            assertThatThrownBy(() -> as("reevibes_server", null, () -> {
                jdbc.execute(change);
                return 0;
            })).as(change).isInstanceOf(DataAccessException.class);
        }
    }

    @Test
    void aShopperCannotReadAnotherConversation() throws Exception {
        Customer victim = signUp("chat-victim@example.com");
        post("/api/ai/chat", victim.token(), Map.of("message", "show my wishlist"));

        post("/api/ai/chat", null, Map.of("message", "show cart", "sessionId", "session-" + victim.id()));

        assertThat(number("select count(*) from ai_conversations where session_id = 'session-" + victim.id() + "'")).isEqualTo(2);
    }

    private MockHttpServletResponse preflight(String origin) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.request(HttpMethod.OPTIONS, "/api/orders").header("Origin", origin)
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "authorization,content-type")).andReturn().getResponse();
    }

    private int number(String query) {
        Integer value = jdbc.queryForObject(query, Integer.class);
        return value == null ? 0 : value;
    }

    private <T> T as(String role, String token, Supplier<T> work) {
        return new TransactionTemplate(transactions).execute(status -> {
            jdbc.queryForObject("select set_config('request.headers', ?, true)", String.class,
                    token == null ? "{}" : "{\"x-reevibes-token\":\"" + token + "\"}");
            jdbc.execute("set local role " + role);
            return work.get();
        });
    }
}
