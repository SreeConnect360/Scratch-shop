package com.reevibes.ai.controller;

import com.reevibes.ai.model.User;
import com.reevibes.ai.repository.UserRepository;
import com.reevibes.ai.security.AdminAuditLog;
import com.reevibes.ai.security.ApiAuthInterceptor;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.AttemptLimiter;
import com.reevibes.ai.security.AuthTokenService;
import com.reevibes.ai.security.CaptchaCheck;
import com.reevibes.ai.security.ClientAddress;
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
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private static final int MAX_SIGNIN_ATTEMPTS = 10;
    /** From all addresses together. Higher, so a stranger's wrong guesses do not quickly lock the owner out. */
    private static final int MAX_SIGNIN_ATTEMPTS_ANYWHERE = 50;
    private static final int MAX_NAME_LENGTH = 90;
    /** The same whether the email has an account or not. */
    private static final String CODE_SENT = "If this email can be used, a code is on its way.";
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
    private final CaptchaCheck captcha;
    private final AdminAuditLog auditLog;

    public AuthController(UserRepository users, AccountService accounts, OtpService otps, AuthTokenService tokens,
                          GoogleIdentityService google, EmailService emails, AttemptLimiter limiter,
                          CaptchaCheck captcha, AdminAuditLog auditLog) {
        this.users = users;
        this.accounts = accounts;
        this.otps = otps;
        this.tokens = tokens;
        this.google = google;
        this.emails = emails;
        this.limiter = limiter;
        this.captcha = captcha;
        this.auditLog = auditLog;
    }

    @PostMapping("/send-otp")
    public Map<String, Object> sendOtp(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        captcha.require(request.get("captchaToken"));
        boolean isReset = "FORGOT_PASSWORD".equalsIgnoreCase(request.get("type"));
        otps.send(email, isReset ? resetRecipient(email) : signUpRecipient(email));
        return Map.of("message", CODE_SENT);
    }

    @PostMapping("/forgot-password")
    public Map<String, Object> forgotPassword(@RequestBody Map<String, String> request) {
        String email = AccountService.normalizeEmail(request.get("email"));
        captcha.require(request.get("captchaToken"));
        otps.send(email, resetRecipient(email));
        return Map.of("message", CODE_SENT);
    }

    private OtpService.Recipient resetRecipient(String email) {
        return users.existsByEmail(email) && !accounts.isSuspended(email)
                ? OtpService.Recipient.GETS_CODE : OtpService.Recipient.NOBODY;
    }

    private OtpService.Recipient signUpRecipient(String email) {
        if (accounts.isSuspended(email)) {
            return OtpService.Recipient.NOBODY;
        }
        return users.existsByEmail(email) ? OtpService.Recipient.ALREADY_REGISTERED : OtpService.Recipient.GETS_CODE;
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
        if (name.length() > MAX_NAME_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please use a shorter name");
        }
        AccountService.requireStrongPassword(request.get("password"));
        requireEmailProof(email, request.get("verificationToken"));
        accounts.requireNotSuspended(email);
        Account account = accounts.register(email, name, request.get("password"));
        try {
            emails.sendWelcomeEmail(email, name);
        } catch (Exception e) {
            log.warn("Could not send the welcome email", e);
        }
        return session("Account registered successfully", account, false);
    }

    @PostMapping("/signin")
    public Map<String, Object> signIn(@RequestBody Map<String, String> request, HttpServletRequest call) {
        return session("Sign in successful", authenticate(request, call), false);
    }

    @PostMapping("/admin/signin")
    public Map<String, Object> adminSignIn(@RequestBody Map<String, String> request, HttpServletRequest call) {
        String address = ClientAddress.of(call);
        Account account;
        try {
            account = authenticate(request, call);
        } catch (ApiException e) {
            auditLog.note(request.get("email"), "SIGN-IN REFUSED", null, e.getStatus().value(), address);
            throw e;
        }
        if (!accounts.isEnabledAdmin(account.email())) {
            auditLog.note(account.email(), "SIGN-IN REFUSED", "not an admin", HttpStatus.FORBIDDEN.value(), address);
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "This account has no admin access yet. An administrator must first set a new password "
                            + "with Forgot Password on the shop sign-in page.");
        }
        auditLog.note(account.email(), "SIGN-IN", null, HttpStatus.OK.value(), address);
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
        AccountService.requireStrongPassword(password);
        if (!password.equals(request.get("confirmPassword"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
        requireEmailProof(email, request.get("verificationToken"));
        accounts.requireNotSuspended(email);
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

    private Account authenticate(Map<String, String> request, HttpServletRequest call) {
        String email = AccountService.normalizeEmail(request.get("email"));
        String password = request.get("password");
        if (password == null || password.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email and password are required");
        }
        String limitKey = "signin:" + email + ":" + ClientAddress.of(call);
        limiter.check(limitKey, MAX_SIGNIN_ATTEMPTS, SIGNIN_WINDOW);
        limiter.check("signin:" + email, MAX_SIGNIN_ATTEMPTS_ANYWHERE, SIGNIN_WINDOW);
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
}
