package com.reevibes.ai.controller;

import com.reevibes.ai.model.User;
import com.reevibes.ai.repository.UserRepository;
import com.reevibes.ai.security.ApiAuthInterceptor;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.AttemptLimiter;
import com.reevibes.ai.security.AuthTokenService;
import com.reevibes.ai.security.SessionPrincipal;
import com.reevibes.ai.service.AccountService;
import com.reevibes.ai.service.AccountService.Account;
import com.reevibes.ai.service.EmailService;
import com.reevibes.ai.service.GoogleIdentityService;
import com.reevibes.ai.service.GoogleIdentityService.Identity;
import com.reevibes.ai.service.OtpService;
import jakarta.servlet.http.HttpServletRequest;
import org.mindrot.jbcrypt.BCrypt;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private static final int MAX_SIGNIN_ATTEMPTS = 10;
    private static final Duration SIGNIN_WINDOW = Duration.ofMinutes(15);
    /** Compared against when the email is unknown, so both cases take the same time. */
    private static final String UNKNOWN_USER_HASH = BCrypt.hashpw("unknown-user", BCrypt.gensalt());

    private final UserRepository users;
    private final AccountService accounts;
    private final OtpService otps;
    private final AuthTokenService tokens;
    private final GoogleIdentityService google;
    private final EmailService emails;
    private final AttemptLimiter limiter;

    public AuthController(UserRepository users, AccountService accounts, OtpService otps, AuthTokenService tokens,
                          GoogleIdentityService google, EmailService emails, AttemptLimiter limiter) {
        this.users = users;
        this.accounts = accounts;
        this.otps = otps;
        this.tokens = tokens;
        this.google = google;
        this.emails = emails;
        this.limiter = limiter;
    }

    @PostMapping("/send-otp")
    public Map<String, Object> sendOtp(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        accounts.requireNotSuspended(email);
        boolean registered = users.existsByEmail(email);
        if ("FORGOT_PASSWORD".equalsIgnoreCase(request.get("type"))) {
            requireRegistered(registered);
        } else if (registered) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email is already registered");
        }
        otps.send(email);
        return Map.of("message", "OTP sent successfully");
    }

    @PostMapping("/forgot-password")
    public Map<String, Object> forgotPassword(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        accounts.requireNotSuspended(email);
        requireRegistered(users.existsByEmail(email));
        otps.send(email);
        return Map.of("message", "Reset OTP sent successfully");
    }

    @PostMapping("/verify-otp")
    public Map<String, Object> verifyOtp(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        String verificationToken = otps.verify(email, request.get("otp"));
        return Map.of("message", "OTP verified successfully", "email", email,
                "verificationToken", verificationToken);
    }

    @PostMapping("/signup")
    public Map<String, Object> signUp(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        String name = request.get("name");
        if (name == null || name.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "All fields are required");
        }
        accounts.requireNotSuspended(email);
        AccountService.requireStrongPassword(request.get("password"));
        requireEmailProof(email, request.get("verificationToken"));
        Account account = accounts.register(email, name, request.get("password"));
        try {
            emails.sendWelcomeEmail(email, name);
        } catch (Exception e) {
            log.warn("Could not send the welcome email", e);
        }
        return session("Account registered successfully", account, false);
    }

    @PostMapping("/signin")
    public Map<String, Object> signIn(@RequestBody Map<String, String> request) {
        return session("Sign in successful", authenticate(request), false);
    }

    @PostMapping("/admin/signin")
    public Map<String, Object> adminSignIn(@RequestBody Map<String, String> request) {
        Account account = authenticate(request);
        if (!accounts.isEnabledAdmin(account.email())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "This account has no admin access yet. An administrator must first set a new password "
                            + "with Forgot Password on the shop sign-in page.");
        }
        return session("Sign in successful", account, true);
    }

    @PostMapping("/google")
    public Map<String, Object> googleSignIn(@RequestBody Map<String, String> request) {
        String idToken = request.get("idToken");
        return externalSession(idToken != null ? google.fromGoogleIdToken(idToken)
                : google.fromGoogleAccessToken(request.get("accessToken")));
    }

    @PostMapping("/supabase")
    public Map<String, Object> supabaseSignIn(@RequestBody Map<String, String> request) {
        return externalSession(google.fromSupabaseAccessToken(request.get("accessToken")));
    }

    @PostMapping("/reset-password")
    public Map<String, Object> resetPassword(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        String password = request.get("password");
        accounts.requireNotSuspended(email);
        AccountService.requireStrongPassword(password);
        if (!password.equals(request.get("confirmPassword"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
        requireEmailProof(email, request.get("verificationToken"));
        accounts.changePassword(email, password);
        tokens.revokeAllFor(email);
        return Map.of("message", "Password updated successfully");
    }

    @GetMapping("/me")
    public Map<String, Object> me(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal) {
        return Map.of("userId", principal.userId(), "email", principal.email(), "admin", principal.admin());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest request) {
        tokens.revoke(ApiAuthInterceptor.bearerToken(request));
        return Map.of("message", "Signed out");
    }

    private Account authenticate(Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        String password = request.get("password");
        if (password == null || password.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email and password are required");
        }
        String limitKey = "signin:" + email;
        limiter.check(limitKey, MAX_SIGNIN_ATTEMPTS, SIGNIN_WINDOW);
        User user = users.findByEmail(email).orElse(null);
        boolean matches = BCrypt.checkpw(password, user == null ? UNKNOWN_USER_HASH : user.getPasswordHash());
        if (user == null || !matches) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        accounts.requireNotSuspended(email);
        limiter.reset(limitKey);
        return accounts.ensureAccount(user);
    }

    private Map<String, Object> externalSession(Identity identity) {
        accounts.requireNotSuspended(identity.email());
        return session("Sign in successful",
                accounts.findOrCreateVerified(identity.email(), identity.name()), false);
    }

    private Map<String, Object> session(String message, Account account, boolean admin) {
        String token = tokens.issueSession(account.userId(), account.email(), admin);
        return Map.of("message", message, "token", token, "user", Map.of(
                // Clients prefix this with "USR-", so the prefix is left off here.
                "id", account.userId().replaceFirst("(?i)^USR-", ""),
                "userId", account.userId(),
                "name", account.fullName(),
                "firstName", account.firstName(),
                "lastName", account.lastName(),
                "email", account.email()));
    }

    private void requireEmailProof(String email, String verificationToken) {
        if (!tokens.consumeEmailProof(email, verificationToken)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Please verify the code sent to your email, then try again.");
        }
    }

    private static void requireRegistered(boolean registered) {
        if (!registered) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Email address is not registered");
        }
    }
}
