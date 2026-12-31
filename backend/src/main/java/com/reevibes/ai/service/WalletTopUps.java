package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** Money a customer adds to the wallet through Razorpay. Every payment is counted once, however often it is reported. */
@Service
public class WalletTopUps {

    public record Payment(String orderId, long amount, String currency) {
    }

    private record TopUp(String userId, BigDecimal amount, boolean isPaid) {
    }

    private static final Logger log = LoggerFactory.getLogger(WalletTopUps.class);
    private static final BigDecimal SMALLEST = BigDecimal.ONE;
    private static final BigDecimal LARGEST = new BigDecimal("50000");

    private final RazorpayClient razorpay;
    private final WalletLedgerService wallet;
    private final CustomerNotifier notifier;
    private final JdbcTemplate jdbc;

    public WalletTopUps(RazorpayClient razorpay, WalletLedgerService wallet, CustomerNotifier notifier, JdbcTemplate jdbc) {
        this.razorpay = razorpay;
        this.wallet = wallet;
        this.notifier = notifier;
        this.jdbc = jdbc;
    }

    public Payment start(String userId, BigDecimal rupees) {
        if (rupees == null || rupees.stripTrailingZeros().scale() > 0
                || rupees.compareTo(SMALLEST) < 0 || rupees.compareTo(LARGEST) > 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a whole amount from ₹1 to ₹50,000.");
        }
        long paise = rupees.movePointRight(2).longValueExact();
        Map<?, ?> created = razorpay.createOrder(Map.of("amount", paise, "currency", "INR",
                "receipt", "wallet_" + System.currentTimeMillis(), "notes", Map.of("purpose", "wallet")));
        if (created == null || created.get("id") == null) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "The payment gateway is unavailable. Please try again.");
        }
        String orderId = created.get("id").toString();
        jdbc.update("INSERT INTO private.wallet_topups (razorpay_order_id, user_id, amount) VALUES (?, ?, ?)",
                orderId, userId, rupees);
        return new Payment(orderId, paise, "INR");
    }

    /** Called right after paying. Returns the new balance. */
    @Transactional
    public BigDecimal confirm(String userId, String orderId, String paymentId, String signature) {
        TopUp topUp = lock(orderId);
        if (topUp == null || !topUp.userId().equals(userId) || paymentId == null || paymentId.isBlank()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "This payment was not found.");
        }
        if (!topUp.isPaid()) {
            razorpay.requirePaid(orderId, paymentId, signature, topUp.amount());
            settle(orderId, paymentId, topUp);
        }
        return wallet.balance(userId);
    }

    /** Razorpay's own message, for customers who closed the page before it could tell us. False when it is not a top-up. */
    @Transactional
    public boolean paid(String orderId, String paymentId, BigDecimal rupees) {
        TopUp topUp = lock(orderId);
        if (topUp == null) {
            return false;
        }
        if (!topUp.isPaid() && rupees.compareTo(topUp.amount()) >= 0) {
            settle(orderId, paymentId, topUp);
        }
        return true;
    }

    /** A payment that filled the wallet must never pay for an order as well. */
    public boolean isTopUp(String orderId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM private.wallet_topups WHERE razorpay_order_id = ?)", Boolean.class, orderId));
    }

    private void settle(String orderId, String paymentId, TopUp topUp) {
        jdbc.update("UPDATE private.wallet_topups SET razorpay_payment_id = ?, paid_at = now() WHERE razorpay_order_id = ?",
                paymentId, orderId);
        wallet.credit(topUp.userId(), topUp.amount());
        String added = OrderRefunds.rupees(topUp.amount());
        notifier.wallet(topUp.userId(), added + " added to your wallet",
                "You can use it for your next order. Reference: " + paymentId + ".");
        log.info("Wallet payment {} was added", orderId);
    }

    private TopUp lock(String orderId) {
        List<TopUp> found = jdbc.query("""
                SELECT user_id, amount, paid_at IS NOT NULL FROM private.wallet_topups WHERE razorpay_order_id = ? FOR UPDATE
                """, (row, index) -> new TopUp(row.getString(1), row.getBigDecimal(2), row.getBoolean(3)), orderId);
        return found.isEmpty() ? null : found.get(0);
    }
}
