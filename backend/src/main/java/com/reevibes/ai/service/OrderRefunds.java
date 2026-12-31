package com.reevibes.ai.service;

import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ShopOrderRepository;
import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Pays a cancelled order back by itself. Wallet money returns at once. An online payment goes back to the card, UPI
 * or bank account it came from: Razorpay is asked again until it accepts, and says later when the money arrived.
 */
@Service
public class OrderRefunds {

    /** Waiting for Razorpay to accept it. */
    public static final String PENDING = "Pending";
    /** Razorpay is sending it to the bank. */
    public static final String PROCESSING = "Processing";
    public static final String COMPLETED = "Completed";
    /** The bank sent it back; the store has to look at it. */
    public static final String FAILED = "Failed";

    private static final Logger log = LoggerFactory.getLogger(OrderRefunds.class);
    private static final String WALLET = "ReeVibes Wallet";
    private static final String UNKNOWN_ACCOUNT = "the account you paid with";
    private static final int DAYS_TO_KEEP_ASKING = 10;

    private final ShopOrderRepository orders;
    private final WalletLedgerService wallet;
    private final RazorpayClient razorpay;
    private final CustomerNotifier notifier;
    private final SyncService sync;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;

    public OrderRefunds(ShopOrderRepository orders, WalletLedgerService wallet, RazorpayClient razorpay,
                        CustomerNotifier notifier, SyncService sync, JdbcTemplate jdbc,
                        PlatformTransactionManager transactions) {
        this.orders = orders;
        this.wallet = wallet;
        this.razorpay = razorpay;
        this.notifier = notifier;
        this.sync = sync;
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(transactions);
    }

    /** Starts the refund of an order that was just cancelled. Does nothing when nothing was paid or it already started. */
    public void start(ShopOrder order) {
        BigDecimal toWallet = walletDue(order);
        BigDecimal online = onlineDue(order);
        if (order.getRefundStatus() != null || toWallet.add(online).signum() <= 0) {
            return;
        }
        order.setRefundAmount(toWallet.add(online));
        order.setRefundStartedAt(LocalDateTime.now());
        if (toWallet.signum() > 0) {
            wallet.credit(order.getUserId(), toWallet);
            notifier.order(order.getUserId(), order.getId(), rupees(toWallet) + " is back in your wallet",
                    rupees(toWallet) + " for order " + order.getId() + " was added to your ReeVibes wallet.");
        }
        if (online.signum() == 0) {
            order.setRefundTo(WALLET);
            order.setRefundReference("WLT-" + order.getId());
            finish(order);
            return;
        }
        String account = order.getPaymentDetail() != null ? order.getPaymentDetail()
                : razorpay.paidWith(order.getRazorpayPaymentId());
        order.setPaymentDetail(account);
        order.setRefundTo(account == null ? "Original payment" : account);
        order.setPaymentStatus("Refund Processing");
        ask(order, online);
        if (!COMPLETED.equals(order.getRefundStatus())) {
            notifier.order(order.getUserId(), order.getId(), "Refund of " + rupees(online) + " started",
                    rupees(online) + " for order " + order.getId() + " goes back to " + accountOf(order)
                            + ". This usually takes up to 3 days.");
        }
    }

    /** For the admin's button: starts a refund that never began, or asks again for one that did not go through. */
    public void push(ShopOrder order) {
        if (order.getRefundStatus() == null) {
            if (walletDue(order).add(onlineDue(order)).signum() <= 0) {
                throw new ApiException(HttpStatus.CONFLICT, "There is nothing left to refund for this order.");
            }
            start(order);
        } else if (FAILED.equals(order.getRefundStatus())) {
            // A refund the bank sent back needs a new key, or Razorpay would answer with the old one again.
            order.setRefundAttempt(order.getRefundAttempt() + 1);
            ask(order, onlineDue(order));
        } else if (PENDING.equals(order.getRefundStatus())) {
            ask(order, onlineDue(order));
        }
        if (PENDING.equals(order.getRefundStatus())) {
            log.warn("Refund of order {} is still waiting: {}", order.getId(), order.getRefundProblem());
        }
    }

    /** Razorpay reports whether the bank took the money. */
    public void reported(String orderId, String refundId, boolean succeeded) {
        change(orderId, order -> {
            boolean isThisRefund = refundId.equals(order.getRefundReference())
                    || PENDING.equals(order.getRefundStatus()) && order.getRefundReference() == null;
            if (!isThisRefund || COMPLETED.equals(order.getRefundStatus())) {
                return;
            }
            order.setRefundReference(refundId);
            settle(order, succeeded);
        });
    }

    /** Asks for refunds Razorpay has not accepted yet, and looks after the ones whose message never arrived. */
    @Scheduled(fixedDelayString = "${app.refunds.interval-ms:1800000}", initialDelayString = "${app.refunds.interval-ms:120000}")
    public void lookAfterOpenOnes() {
        List<String> open = jdbc.queryForList("""
                SELECT id FROM public.shop_orders WHERE refund_status IN ('Pending', 'Processing')
                AND refund_started_at > now() - make_interval(days => ?) ORDER BY refund_started_at LIMIT 50
                """, String.class, DAYS_TO_KEEP_ASKING);
        for (String id : open) {
            try {
                change(id, this::lookAfter);
            } catch (RuntimeException e) {
                log.error("The refund of order {} could not be looked after", id, e);
            }
        }
        if (!open.isEmpty()) {
            sync.bumpVersion();
        }
    }

    private void lookAfter(ShopOrder order) {
        if (PENDING.equals(order.getRefundStatus())) {
            ask(order, onlineDue(order));
            return;
        }
        String state = razorpay.refundState(order.getRazorpayPaymentId(), order.getRefundReference());
        if ("processed".equals(state) || "failed".equals(state)) {
            settle(order, "processed".equals(state));
        }
    }

    private void ask(ShopOrder order, BigDecimal online) {
        try {
            RazorpayClient.Refund refund = razorpay.refund(order.getRazorpayPaymentId(), online,
                    order.getId() + "-cancel-" + order.getRefundAttempt(), Map.of("order_id", order.getId()));
            order.setRefundReference(refund.id());
            order.setRefundStatus(PROCESSING);
            order.setRefundProblem(null);
            if (refund.processed()) {
                settle(order, true);
            }
        } catch (RazorpayClient.RefundRefused e) {
            if (e.isAlreadyRefunded()) {
                order.setRefundReference(order.getRazorpayPaymentId());
                settle(order, true);
                return;
            }
            order.setRefundAttempt(order.getRefundAttempt() + 1);
            waiting(order, e);
        } catch (ApiException e) {
            // It may have gone through all the same, so the next try uses the same key.
            waiting(order, e);
        }
    }

    private static void waiting(ShopOrder order, ApiException reason) {
        order.setRefundStatus(PENDING);
        order.setRefundProblem(reason.getMessage());
        log.warn("The refund of order {} waits: {}", order.getId(), reason.getMessage());
    }

    private void settle(ShopOrder order, boolean succeeded) {
        if (!succeeded) {
            order.setRefundStatus(FAILED);
            order.setPaymentStatus("Refund Failed");
            order.setRefundProblem("The bank did not accept refund " + order.getRefundReference() + ".");
            return;
        }
        finish(order);
        BigDecimal online = amount(order.getRazorpayAmountPaid());
        notifier.order(order.getUserId(), order.getId(), "Refund completed",
                rupees(online) + " for order " + order.getId() + " was sent back to " + accountOf(order)
                        + ". Your bank may need a few days to show it. Reference: " + order.getRefundReference() + ".");
    }

    private static void finish(ShopOrder order) {
        order.setRefundStatus(COMPLETED);
        order.setRefundDoneAt(LocalDateTime.now());
        order.setRefundProblem(null);
        order.setPaymentStatus("Refunded");
    }

    /** One change at a time: a webhook, the owner's click and the timer can meet. */
    private void change(String orderId, Consumer<ShopOrder> work) {
        transaction.executeWithoutResult(status -> {
            jdbc.queryForList("SELECT id FROM public.shop_orders WHERE id = ? FOR UPDATE", orderId);
            orders.findById(orderId).ifPresent(order -> {
                work.accept(order);
                orders.save(order);
            });
        });
    }

    private static BigDecimal walletDue(ShopOrder order) {
        // "Partially Refunded" on a cancelled order means that its wallet part went back already.
        return statusOf(order).contains("refunded") ? BigDecimal.ZERO : CheckoutService.walletShare(order);
    }

    private static BigDecimal onlineDue(ShopOrder order) {
        boolean hasPayment = order.getRazorpayPaymentId() != null && !order.getRazorpayPaymentId().isBlank();
        return !hasPayment || statusOf(order).equals("refunded") ? BigDecimal.ZERO : amount(order.getRazorpayAmountPaid());
    }

    private static String statusOf(ShopOrder order) {
        return String.valueOf(order.getPaymentStatus()).toLowerCase(Locale.ROOT);
    }

    private static String accountOf(ShopOrder order) {
        return order.getPaymentDetail() == null ? UNKNOWN_ACCOUNT : "your " + order.getPaymentDetail();
    }

    private static BigDecimal amount(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    static String rupees(BigDecimal amount) {
        BigDecimal plain = amount.stripTrailingZeros();
        return "₹" + (plain.scale() < 0 ? plain.setScale(0) : plain).toPlainString();
    }
}
