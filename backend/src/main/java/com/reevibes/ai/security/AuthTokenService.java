package com.reevibes.ai.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Issues and resolves opaque random tokens. Only a SHA-256 hash is stored, so reading the table does
 * not reveal a usable token, and deleting the row revokes it. The database's row level security
 * functions read the same table.
 */
@Service
public class AuthTokenService {

    private static final String KIND_EMAIL_PROOF = "email_proof";
    private static final String KIND_SESSION = "session";
    private static final Duration CUSTOMER_SESSION = Duration.ofDays(30);
    private static final Duration ADMIN_SESSION = Duration.ofHours(12);
    private static final Duration PROOF_LIFETIME = Duration.ofMinutes(15);
    private static final int TOKEN_BYTES = 32;

    private final JdbcTemplate jdbc;
    private final SecureRandom random = new SecureRandom();

    public AuthTokenService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String issueSession(String userId, String email, boolean admin) {
        return issue(KIND_SESSION, userId, email, admin ? "ADMIN" : "CUSTOMER",
                admin ? ADMIN_SESSION : CUSTOMER_SESSION);
    }

    /** Short-lived, single-use evidence that the caller entered the code sent to this email. */
    public String issueEmailProof(String email) {
        return issue(KIND_EMAIL_PROOF, null, email, "NONE", PROOF_LIFETIME);
    }

    public Optional<SessionPrincipal> resolveSession(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        return jdbc.query("""
                SELECT t.user_id, t.email, t.role FROM public.auth_tokens t
                WHERE t.token_hash = ? AND t.kind = 'session' AND t.expires_at > now()
                  AND NOT EXISTS (SELECT 1 FROM public.customer_accounts c
                                  WHERE c.id = t.user_id AND lower(c.status) = 'suspended')
                  AND (t.role <> 'ADMIN' OR EXISTS (SELECT 1 FROM public.admin_accounts a
                                                    WHERE lower(a.email) = lower(t.email) AND a.enabled))
                """,
                (rs, i) -> new SessionPrincipal(rs.getString("user_id"), rs.getString("email"),
                        "ADMIN".equals(rs.getString("role"))),
                hash(token)).stream().findFirst();
    }

    /** Uses up the proof. Returns false when it is missing, expired, already used or for another email. */
    public boolean consumeEmailProof(String email, String token) {
        if (token == null || token.isBlank()) {
            return false;
        }
        return jdbc.update("""
                DELETE FROM public.auth_tokens
                WHERE token_hash = ? AND kind = ? AND lower(email) = lower(?) AND expires_at > now()
                """, hash(token), KIND_EMAIL_PROOF, email) == 1;
    }

    public void revoke(String token) {
        if (token != null && !token.isBlank()) {
            jdbc.update("DELETE FROM public.auth_tokens WHERE token_hash = ?", hash(token));
        }
    }

    public void revokeAllFor(String email) {
        jdbc.update("DELETE FROM public.auth_tokens WHERE lower(email) = lower(?)", email);
    }

    @Scheduled(fixedDelay = 3_600_000)
    public void deleteExpired() {
        jdbc.update("DELETE FROM public.auth_tokens WHERE expires_at < now()");
    }

    private String issue(String kind, String userId, String email, String role, Duration lifetime) {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update("""
                INSERT INTO public.auth_tokens (token_hash, kind, user_id, email, role, expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, hash(token), kind, userId, email, role, Timestamp.from(Instant.now().plus(lifetime)));
        return token;
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is unavailable", e);
        }
    }
}
