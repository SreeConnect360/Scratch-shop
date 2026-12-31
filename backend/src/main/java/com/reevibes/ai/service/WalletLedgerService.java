package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Wallet balances live in customer_accounts; platform_users keeps a copy for older clients. */
@Service
public class WalletLedgerService {

    public record Redemption(BigDecimal amount, BigDecimal balance) {
    }

    private final JdbcTemplate jdbc;

    public WalletLedgerService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Takes the amount only if the balance covers it. */
    public boolean debit(String userId, BigDecimal amount) {
        boolean taken = jdbc.update("""
                UPDATE public.customer_accounts SET wallet_balance = wallet_balance - ?, updated_at = now()
                WHERE id = ? AND wallet_balance >= ?
                """, amount, userId, amount) == 1;
        if (taken) {
            copyBalance(userId);
        }
        return taken;
    }

    public boolean covers(String userId, BigDecimal amount) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM public.customer_accounts WHERE id = ? AND wallet_balance >= ?)
                """, Boolean.class, userId, amount));
    }

    public void credit(String userId, BigDecimal amount) {
        jdbc.update("""
                UPDATE public.customer_accounts
                SET wallet_balance = coalesce(wallet_balance, 0) + ?, updated_at = now() WHERE id = ?
                """, amount, userId);
        copyBalance(userId);
    }

    public BigDecimal balance(String userId) {
        BigDecimal found = jdbc.queryForObject("SELECT wallet_balance FROM public.customer_accounts WHERE id = ?",
                BigDecimal.class, userId);
        return found == null ? BigDecimal.ZERO : found;
    }

    @Transactional
    public Redemption redeem(String userId, String code) {
        if (code == null || code.isBlank()) {
            throw rejected("Invalid gift card or coupon code.");
        }
        String cleanCode = code.trim().toUpperCase();
        BigDecimal amount = useGiftCard(userId, cleanCode);
        if (amount == null) {
            amount = useCoupon(cleanCode);
        }
        if (amount.signum() <= 0) {
            throw rejected("This code does not contain a valid wallet credit balance.");
        }
        int recorded = jdbc.update("""
                INSERT INTO public.wallet_redemptions (user_id, code, amount) VALUES (?, ?, ?)
                ON CONFLICT DO NOTHING
                """, userId, cleanCode, amount);
        if (recorded == 0) {
            throw rejected("You have already redeemed this code on your account.");
        }
        credit(userId, amount);
        return new Redemption(amount, balance(userId));
    }

    private BigDecimal useGiftCard(String userId, String code) {
        List<Map<String, Object>> cards = jdbc.queryForList(
                "SELECT * FROM public.wallet_gift_cards WHERE upper(code) = ? FOR UPDATE", code);
        if (cards.isEmpty()) {
            return null;
        }
        Map<String, Object> card = cards.get(0);
        String status = String.valueOf(card.get("status"));
        if ("Inactive".equals(status)) {
            throw rejected("Gift card is inactive.");
        }
        if ("Expired".equals(status) || ("custom".equals(card.get("validity_type"))
                && isPast(card.get("expiry_date")))) {
            throw rejected("Gift card has expired.");
        }
        int used = number(card.get("used_count"));
        boolean limited = "custom".equals(card.get("usage_type")) && card.get("usage_limit") != null;
        int limit = number(card.get("usage_limit"));
        if ("Fully Redeemed".equals(status) || (limited && used >= limit)) {
            throw rejected("Gift card usage limit has been reached.");
        }
        String redeemedUsers = card.get("redeemed_users") == null ? "" : card.get("redeemed_users").toString();
        if (List.of(redeemedUsers.split("[^A-Za-z0-9-]+")).contains(userId)) {
            throw rejected("You have already redeemed this code on your account.");
        }
        jdbc.update("""
                UPDATE public.wallet_gift_cards SET used_count = ?, status = ?, updated_at = now() WHERE id = ?
                """, used + 1, limited && used + 1 >= limit ? "Fully Redeemed" : status, card.get("id"));
        return new BigDecimal(card.get("amount").toString());
    }

    private BigDecimal useCoupon(String code) {
        List<Map<String, Object>> coupons = jdbc.queryForList(
                "SELECT * FROM public.shop_coupons WHERE upper(code) = ? FOR UPDATE", code);
        if (coupons.isEmpty()) {
            throw rejected("Invalid gift card or coupon code.");
        }
        Map<String, Object> coupon = coupons.get(0);
        if (!"wallet".equalsIgnoreCase(String.valueOf(coupon.get("type")))) {
            throw rejected("This coupon is a checkout discount. Apply it in your cart.");
        }
        if (!Boolean.TRUE.equals(coupon.get("active"))) {
            throw rejected("Coupon code is inactive.");
        }
        if (!"unlimited".equals(coupon.get("expiry_date")) && isPast(coupon.get("expiry_date"))) {
            throw rejected("Coupon code has expired.");
        }
        int limit = number(coupon.get("usage_limit"));
        if (limit > 0 && number(coupon.get("used_count")) >= limit) {
            throw rejected("Coupon usage limit has been reached.");
        }
        jdbc.update("UPDATE public.shop_coupons SET used_count = coalesce(used_count, 0) + 1 WHERE upper(code) = ?", code);
        return new BigDecimal(coupon.get("discount").toString());
    }

    private void copyBalance(String userId) {
        jdbc.update("""
                UPDATE public.platform_users p SET wallet_balance = c.wallet_balance
                FROM public.customer_accounts c WHERE c.id = p.id AND p.id = ?
                """, userId);
    }

    private static boolean isPast(Object isoDate) {
        return isoDate != null && !isoDate.toString().isBlank()
                && isoDate.toString().compareTo(LocalDate.now().toString()) < 0;
    }

    private static int number(Object value) {
        return value instanceof Number n ? n.intValue() : 0;
    }

    private static ApiException rejected(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
