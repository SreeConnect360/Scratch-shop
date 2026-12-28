package com.reevibes.ai.service;

import com.reevibes.ai.model.User;
import com.reevibes.ai.repository.UserRepository;
import com.reevibes.ai.security.ApiException;
import org.mindrot.jbcrypt.BCrypt;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/** Creates accounts and keeps the login, backend and storefront account rows in step. */
@Service
public class AccountService {

    private static final String SUSPENDED_MESSAGE =
            "This account has been suspended. For any queries, please email us at reevibes05@gmail.com";
    private static final int MAX_EMAIL_LENGTH = 100;
    private static final Pattern EMAIL = Pattern.compile("[^\\s@<>\"',;]+@[^\\s@<>\"',;]+");
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_PASSWORD_LENGTH = 15;

    public record Account(String userId, String email, String firstName, String lastName) {
        public String fullName() {
            return (firstName + " " + lastName).trim();
        }
    }

    private final JdbcTemplate jdbc;
    private final UserRepository users;

    public AccountService(JdbcTemplate jdbc, UserRepository users) {
        this.jdbc = jdbc;
        this.users = users;
    }

    public static String normalizeEmail(String email) {
        if (email == null || email.length() > MAX_EMAIL_LENGTH || !EMAIL.matcher(email.trim()).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A valid email is required");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public static void requireStrongPassword(String password) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        }
        if (password.length() > MAX_PASSWORD_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be less than 16 characters");
        }
        requirePattern(password, ".*[a-z].*", "one lowercase letter");
        requirePattern(password, ".*[A-Z].*", "one uppercase letter");
        requirePattern(password, ".*[0-9].*", "one number");
        requirePattern(password, ".*[^A-Za-z0-9].*", "one symbol");
    }

    private static void requirePattern(String password, String pattern, String label) {
        if (!password.matches(pattern)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must include at least " + label);
        }
    }

    public void requireNotSuspended(String email) {
        if (isSuspended(email)) {
            throw new ApiException(HttpStatus.FORBIDDEN, SUSPENDED_MESSAGE);
        }
    }

    public boolean isSuspended(String email) {
        Integer suspended = jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM public.customer_accounts
                        WHERE lower(email) = ? AND lower(status) = 'suspended')
                     + (SELECT count(*) FROM public.platform_users
                        WHERE lower(email) = ? AND lower(status) = 'suspended')
                """, Integer.class, email, email);
        return suspended != null && suspended > 0;
    }

    @Transactional
    public Account register(String email, String name, String password) {
        requireStrongPassword(password);
        if (users.existsByEmail(email)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email is already registered");
        }
        return ensureAccount(createUser(email, name, password));
    }

    /** For identities already proven by Google. New users get a random password they can reset. */
    @Transactional
    public Account findOrCreateVerified(String email, String name) {
        User user = users.findByEmail(email).orElseGet(() ->
                createUser(email, name, UUID.randomUUID().toString()));
        return ensureAccount(user);
    }

    @Transactional
    public Account ensureAccount(User user) {
        String email = normalizeEmail(user.getEmail());
        String[] parts = (user.getName() == null ? "" : user.getName().trim()).split("\\s+", 2);
        String firstName = parts[0].isEmpty() ? "Member" : parts[0];
        String lastName = parts.length > 1 ? parts[1] : "";
        // Accounts that predate this service may carry a different id; keep it so their orders stay linked.
        String userId = jdbc.query("""
                SELECT id FROM (
                    SELECT id, 1 AS priority FROM public.customer_accounts WHERE lower(email) = ?
                    UNION ALL
                    SELECT id, 2 FROM public.platform_users WHERE lower(email) = ?
                ) existing ORDER BY priority LIMIT 1
                """, (rs, i) -> rs.getString(1), email, email)
                .stream().findFirst().orElse("USR-" + user.getId());

        jdbc.update("""
                INSERT INTO public.platform_users (id, first_name, last_name, email, status, roles)
                SELECT ?, ?, ?, ?, 'Active', 'General'
                WHERE NOT EXISTS (SELECT 1 FROM public.platform_users WHERE id = ? OR lower(email) = ?)
                """, userId, firstName, lastName, email, userId, email);
        jdbc.update("""
                INSERT INTO public.customer_accounts (id, email, first_name, last_name, status, roles, wallet_balance)
                SELECT ?, ?, ?, ?, 'Active', 'General', 0
                WHERE NOT EXISTS (SELECT 1 FROM public.customer_accounts WHERE id = ? OR lower(email) = ?)
                """, userId, email, firstName, lastName, userId, email);
        jdbc.update("UPDATE public.customer_accounts SET last_login = now() WHERE id = ?", userId);
        return new Account(userId, email, firstName, lastName);
    }

    @Transactional
    public void changePassword(String email, String password) {
        requireStrongPassword(password);
        User user = users.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        user.setPasswordHash(BCrypt.hashpw(password, BCrypt.gensalt()));
        user.setEmailVerified(true);
        users.save(user);
        // Admin sign-in stays off until its owner has set a password through a code sent to their email.
        jdbc.update("UPDATE public.admin_accounts SET enabled = true WHERE lower(email) = ?", email);
    }

    @Transactional
    public void changeEmail(String userId, String oldEmail, String newEmail) {
        Integer taken = jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM public.users WHERE lower(email) = ?)
                     + (SELECT count(*) FROM public.customer_accounts WHERE lower(email) = ?)
                """, Integer.class, newEmail, newEmail);
        if (taken != null && taken > 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email is already registered");
        }
        jdbc.update("UPDATE public.users SET email = ? WHERE lower(email) = lower(?)", newEmail, oldEmail);
        jdbc.update("UPDATE public.platform_users SET email = ? WHERE id = ?", newEmail, userId);
        jdbc.update("UPDATE public.customer_accounts SET email = ?, updated_at = now() WHERE id = ?", newEmail, userId);
        jdbc.update("UPDATE public.auth_tokens SET email = ? WHERE user_id = ?", newEmail, userId);
    }

    /** Copies the details in {@code changes} to the storefront row, which the shop and the admin read. */
    public void copyProfileToStorefront(String userId, Map<String, Object> changes) {
        jdbc.update("""
                UPDATE public.customer_accounts
                SET first_name = coalesce(?, first_name), last_name = coalesce(?, last_name),
                    phone = coalesce(?, phone), country = coalesce(?, country),
                    dob = coalesce(?, dob), gender = coalesce(?, gender), updated_at = now()
                WHERE id = ?
                """, text(changes, "firstName"), text(changes, "lastName"), text(changes, "phone"),
                text(changes, "country"), text(changes, "dob"), text(changes, "gender"), userId);
    }

    /** Null means the detail was not sent and stays as it is; an empty text clears it. */
    private static String text(Map<String, Object> changes, String key) {
        Object value = changes.get(key);
        return value == null ? null : value.toString().trim();
    }

    /** Removes the login, both profile rows and every session. Past orders stay for the store's records. */
    @Transactional
    public void delete(String userId) {
        List<String> emails = jdbc.queryForList("""
                SELECT lower(email) FROM public.customer_accounts WHERE id = ? AND email IS NOT NULL
                UNION SELECT lower(email) FROM public.platform_users WHERE id = ? AND email IS NOT NULL
                """, String.class, userId, userId);
        for (String email : emails) {
            jdbc.update("DELETE FROM public.auth_tokens WHERE lower(email) = ?", email);
            jdbc.update("DELETE FROM public.users WHERE lower(email) = ?", email);
        }
        jdbc.update("DELETE FROM public.auth_tokens WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.platform_users WHERE id = ?", userId);
        jdbc.update("DELETE FROM public.customer_accounts WHERE id = ?", userId);
    }

    public boolean isEnabledAdmin(String email) {
        return !jdbc.queryForList(
                "SELECT 1 FROM public.admin_accounts WHERE lower(email) = ? AND enabled", email).isEmpty();
    }

    private User createUser(String email, String name, String password) {
        User user = new User();
        user.setName(name == null || name.isBlank() ? email.substring(0, email.indexOf('@')) : name.trim());
        user.setEmail(email);
        user.setPasswordHash(BCrypt.hashpw(password, BCrypt.gensalt()));
        user.setEmailVerified(true);
        user.setCreatedAt(LocalDateTime.now());
        return users.save(user);
    }
}
