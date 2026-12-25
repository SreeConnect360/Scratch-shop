package com.reevibes.ai;

import com.reevibes.ai.service.GoogleIdentityService.Identity;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

class AuthFlowTest extends ApiTestBase {

    private static final String NEW_PASSWORD = "N3w!passwd";

    @Test
    void signUpNeedsAVerifiedEmail() throws Exception {
        Map<String, String> body = Map.of("name", "A", "email", "noproof@example.com", "password", PASSWORD);

        assertThat(post("/api/auth/signup", null, body).status()).isEqualTo(403);
    }

    @Test
    void passwordResetNeedsTheEmailedCode() throws Exception {
        signUp("reset@example.com");
        Map<String, String> reset = Map.of("email", "reset@example.com",
                "password", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD);

        assertThat(post("/api/auth/reset-password", null, reset).status()).isEqualTo(403);
        assertThat(signIn("reset@example.com", PASSWORD)).isEqualTo(200);
    }

    @Test
    void verifiedResetWorksOnceAndEndsOldSessions() throws Exception {
        Customer customer = signUp("reset2@example.com");
        String proof = verifiedEmail(customer.email(), "FORGOT_PASSWORD");
        Map<String, String> reset = Map.of("email", customer.email(), "password", NEW_PASSWORD,
                "confirmPassword", NEW_PASSWORD, "verificationToken", proof);

        assertThat(post("/api/auth/reset-password", null, reset).status()).isEqualTo(200);
        assertThat(signIn(customer.email(), NEW_PASSWORD)).isEqualTo(200);
        assertThat(get("/api/auth/me", customer.token()).status()).isEqualTo(401);
        assertThat(post("/api/auth/reset-password", null, reset).status()).isEqualTo(403);
    }

    @Test
    void proofForOneEmailCannotResetAnother() throws Exception {
        signUp("victim@example.com");
        signUp("attacker@example.com");
        String proof = verifiedEmail("attacker@example.com", "FORGOT_PASSWORD");

        assertThat(post("/api/auth/reset-password", null, Map.of("email", "victim@example.com",
                "password", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD, "verificationToken", proof)).status())
                .isEqualTo(403);
    }

    @Test
    void customersCannotSignInAsAdmin() throws Exception {
        signUp("notadmin@example.com");

        assertThat(post("/api/auth/admin/signin", null,
                Map.of("email", "notadmin@example.com", "password", PASSWORD)).status()).isEqualTo(403);
    }

    @Test
    void adminMustResetThePasswordBeforeFirstSignIn() throws Exception {
        signUp("owner@example.com");
        jdbc.update("insert into admin_accounts (email) values ('owner@example.com')");
        assertThat(adminSignIn("owner@example.com", PASSWORD)).isEqualTo(403);

        post("/api/auth/reset-password", null, Map.of("email", "owner@example.com", "password", NEW_PASSWORD,
                "confirmPassword", NEW_PASSWORD,
                "verificationToken", verifiedEmail("owner@example.com", "FORGOT_PASSWORD")));

        assertThat(adminSignIn("owner@example.com", NEW_PASSWORD)).isEqualTo(200);
    }

    @Test
    void repeatedWrongPasswordsAreBlocked() throws Exception {
        signUp("guess@example.com");
        for (int i = 0; i < 10; i++) {
            assertThat(signIn("guess@example.com", "wrong")).isEqualTo(401);
        }
        assertThat(signIn("guess@example.com", PASSWORD)).isEqualTo(429);
    }

    @Test
    void googleSignInKeepsTheExistingAccountId() throws Exception {
        jdbc.update("insert into customer_accounts (id, email, status, wallet_balance) "
                + "values ('USR-LEGACY', 'g@example.com', 'Active', 40)");
        when(google.fromGoogleAccessToken("google-token")).thenReturn(new Identity("g@example.com", "G User"));

        Response response = post("/api/auth/google", null, Map.of("accessToken", "google-token"));

        assertThat(response.json().get("user").get("userId").asText()).isEqualTo("USR-LEGACY");
        assertThat(balance("USR-LEGACY")).isEqualTo(40);
    }

    @Test
    void suspendingAnAccountEndsItsSession() throws Exception {
        Customer customer = signUp("suspended@example.com");
        jdbc.update("update customer_accounts set status = 'Suspended' where id = ?", customer.id());

        assertThat(get("/api/auth/me", customer.token()).status()).isEqualTo(401);
        assertThat(signIn(customer.email(), PASSWORD)).isEqualTo(403);
    }

    @Test
    void changingEmailNeedsACodeSentToTheNewAddress() throws Exception {
        Customer customer = signUp("old@example.com");
        assertThat(call(HttpMethod.PUT, "/api/customers/change-email", customer.token(),
                Map.of("oldEmail", "old@example.com", "newEmail", "new@example.com")).status()).isEqualTo(403);

        String proof = verifiedEmail("new@example.com", "SIGNUP");
        assertThat(call(HttpMethod.PUT, "/api/customers/change-email", customer.token(),
                Map.of("newEmail", "new@example.com", "verificationToken", proof)).status()).isEqualTo(200);
        assertThat(signIn("new@example.com", PASSWORD)).isEqualTo(200);
    }

    @Test
    void signOutRevokesTheToken() throws Exception {
        Customer customer = signUp("logout@example.com");
        post("/api/auth/logout", customer.token(), Map.of());

        assertThat(get("/api/auth/me", customer.token()).status()).isEqualTo(401);
    }

    private int signIn(String email, String password) throws Exception {
        return post("/api/auth/signin", null, Map.of("email", email, "password", password)).status();
    }

    private int adminSignIn(String email, String password) throws Exception {
        return post("/api/auth/admin/signin", null, Map.of("email", email, "password", password)).status();
    }
}
