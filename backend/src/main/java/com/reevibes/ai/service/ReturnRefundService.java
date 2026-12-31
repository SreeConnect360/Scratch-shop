package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ReturnRequestRepository;
import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Set;

/** Takes a return from request to refund: approve, collect, receive, pay back. */
@Service
public class ReturnRefundService {

    private static final DateTimeFormatter REFUND_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final Set<String> AWAITING_APPROVAL = Set.of(
            ShipmentStatus.RETURN_REQUESTED, "Under Review", ShipmentStatus.PICKUP_CANCELLED);
    private static final Set<String> SETTLED = Set.of(
            ShipmentStatus.REFUND_COMPLETED, ShipmentStatus.REFUND_PROCESSING, "Refunded", "Refund Processed");

    private final ReturnRequestRepository returns;
    private final OrderFulfillmentService orders;
    private final CheckoutService checkout;
    private final ShiprocketService shiprocket;
    private final RazorpayClient razorpay;
    private final WalletLedgerService wallet;
    private final OrderHistory history;
    private final CustomerNotifier notifier;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public ReturnRefundService(ReturnRequestRepository returns, OrderFulfillmentService orders, CheckoutService checkout,
                         ShiprocketService shiprocket, RazorpayClient razorpay, WalletLedgerService wallet,
                         OrderHistory history, CustomerNotifier notifier, JdbcTemplate jdbc, ObjectMapper json) {
        this.returns = returns;
        this.orders = orders;
        this.checkout = checkout;
        this.shiprocket = shiprocket;
        this.razorpay = razorpay;
        this.wallet = wallet;
        this.history = history;
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.json = json;
    }

    /**
     * Approves the return and, unless the customer sends the parcel themselves, creates it under Shiprocket's
     * "Return Orders". If Shiprocket refuses it, the request stays waiting for approval.
     */
    @Transactional
    public ReturnRequest approve(String id, Map<String, Object> options) {
        ReturnRequest request = lock(id);
        boolean hasPickup = request.getShiprocketReturnOrderId() != null
                && !request.getShiprocketReturnOrderId().isBlank();
        boolean isPickupMissing = Set.of(ShipmentStatus.RETURN_APPROVED, ShipmentStatus.PICKUP_SCHEDULED)
                .contains(request.getStatus()) && !hasPickup;
        if (!AWAITING_APPROVAL.contains(request.getStatus()) && !isPickupMissing) {
            throw conflict("This return is already " + request.getStatus() + ".");
        }
        boolean wantsPickup = options == null || !Boolean.FALSE.equals(options.get("pickup"));
        if (wantsPickup) {
            registerPickup(request, options);
        }
        request.setStatus(ShipmentStatus.RETURN_APPROVED);
        notifier.order(request.getCustomerId(), request.getOrderId(), "Return approved", "Your return of "
                + request.getProductName() + " (order " + request.getOrderId() + ") is approved. "
                + (wantsPickup ? "A courier will collect it." : "We will contact you about sending it back."));
        return returns.save(request);
    }

    private void registerPickup(ReturnRequest request, Map<String, Object> options) {
        ShopOrder order = orders.get(request.getOrderId());
        DeliveryAddress from = DeliveryAddress.of(order, json).with(options).requireComplete();
        String email = orders.emailOf(request.getCustomerId());
        if (email == null) {
            throw conflict("This customer's account has no email address, which Shiprocket needs.");
        }
        boolean isSecondAttempt = request.getShiprocketReturnOrderId() != null;
        String reference = isSecondAttempt ? request.getId() + "-" + request.getShiprocketReturnOrderId()
                : request.getId();
        ShiprocketService.Registration registered = shiprocket.createReturn(request, reference, from, email,
                OrderFulfillmentService.parcelFrom(options));
        request.setShiprocketReturnOrderId(registered.orderId());
        request.setShiprocketReturnShipmentId(registered.shipmentId());
        request.setReturnAwb(null);
        request.setReturnCourier(null);
        request.setReturnScansJson(null);
        request.setPickupDate(null);
    }

    @Transactional
    public ReturnRequest reject(String id, String reason) {
        ReturnRequest request = lock(id);
        if (reason == null || reason.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tell the customer why the return is refused.");
        }
        if (isRefundStarted(request)) {
            throw conflict("This return is already " + request.getStatus() + ".");
        }
        request.setStatus(ShipmentStatus.REJECTED);
        request.setRejectionReason(reason.trim());
        notifier.order(request.getCustomerId(), request.getOrderId(), "Return not accepted",
                "Your return of " + request.getProductName() + " was not accepted: " + reason.trim());
        return returns.save(request);
    }

    @Transactional
    public ReturnRequest markReceived(String id) {
        ReturnRequest request = lock(id);
        if (isRefundStarted(request) || ShipmentStatus.REJECTED.equals(request.getStatus())
                || AWAITING_APPROVAL.contains(request.getStatus())) {
            throw conflict("A return that is " + request.getStatus() + " cannot be marked as received.");
        }
        request.setStatus(ShipmentStatus.RETURN_RECEIVED);
        return returns.save(request);
    }

    @Transactional
    public ReturnRequest sync(String id) {
        ReturnRequest request = lock(id);
        if (request.getShiprocketReturnOrderId() == null || request.getShiprocketReturnOrderId().isBlank()) {
            return request;
        }
        return apply(request, shiprocket.progress(request.getShiprocketReturnOrderId()));
    }

    @Transactional
    public ReturnRequest apply(ReturnRequest request, ShiprocketService.Progress progress) {
        if (progress.awb() != null) request.setReturnAwb(progress.awb());
        if (progress.courier() != null) request.setReturnCourier(progress.courier());
        if (progress.scans() != null && !progress.scans().isEmpty()) {
            request.setReturnScansJson(write(progress.scans()));
        }
        String status = ShipmentStatus.forReturn(progress.status(), request.getStatus());
        if (ShipmentStatus.RETURN_APPROVED.equals(status) && request.getReturnAwb() != null) {
            status = ShipmentStatus.PICKUP_SCHEDULED;
        }
        request.setStatus(status);
        return returns.save(request);
    }

    /**
     * Pays the customer back once. Money that came from Razorpay goes back there and the rest, including cash
     * orders, goes to the wallet, unless the owner chose the wallet for all of it.
     */
    @Transactional
    public ReturnRequest refund(String id, boolean allToWallet) {
        ReturnRequest request = lock(id);
        if (SETTLED.contains(request.getStatus())) {
            return request;
        }
        boolean isRetry = ShipmentStatus.REFUND_FAILED.equals(request.getStatus());
        if (!isRetry && !ShipmentStatus.RETURN_RECEIVED.equals(request.getStatus())) {
            throw conflict("Mark the item as received before refunding it.");
        }
        ShopOrder order = orders.get(request.getOrderId());
        BigDecimal alreadyInWallet = isRetry ? amount(request.getWalletRefundAmount()) : BigDecimal.ZERO;
        BigDecimal due = requireAffordable(request, order).subtract(alreadyInWallet);
        BigDecimal online = allToWallet ? BigDecimal.ZERO : onlineShare(request, order, due, isRetry);
        BigDecimal toWallet = due.subtract(online);

        RazorpayClient.Refund sent = null;
        if (online.signum() > 0) {
            String attempt = isRetry && request.getRefundTransactionId() != null
                    ? request.getRefundTransactionId() : "first";
            sent = razorpay.refund(order.getRazorpayPaymentId(), online, request.getId() + "-" + attempt,
                    Map.of("order_id", order.getId(), "return_id", request.getId()));
            request.setRazorpayRefundId(sent.id());
        }
        if (toWallet.signum() > 0) {
            wallet.credit(request.getCustomerId(), toWallet);
            request.setWalletTransactionId("WLT-" + request.getId());
        }
        BigDecimal walletTotal = alreadyInWallet.add(toWallet);
        request.setWalletRefundAmount(walletTotal);
        request.setRazorpayRefundAmount(online);
        request.setRefundTransactionId(sent != null ? sent.id() : request.getWalletTransactionId());
        request.setRefundDate(LocalDateTime.now().format(REFUND_DATE));
        request.setRefundMethod(online.signum() == 0 ? "ReeVibes Wallet"
                : walletTotal.signum() == 0 ? "Original payment (Razorpay)" : "Razorpay + ReeVibes Wallet");
        request.setStatus(sent == null || sent.processed()
                ? ShipmentStatus.REFUND_COMPLETED : ShipmentStatus.REFUND_PROCESSING);
        ReturnRequest saved = returns.save(request);
        if (!isRetry) {
            checkout.restock(request.getProductId(), request.getSelectedSize(), units(request));
        }
        settleOrder(order, saved);
        notifier.order(request.getCustomerId(), request.getOrderId(), "Refund sent", refundMessage(online, walletTotal, request));
        return saved;
    }

    /** Razorpay reports later whether the bank took the money. */
    @Transactional
    public void refundReported(String returnId, String refundId, boolean succeeded) {
        ReturnRequest request = (returnId == null ? returns.findFirstByRazorpayRefundId(refundId)
                : returns.findById(returnId)).orElse(null);
        if (request == null || !refundId.equals(request.getRazorpayRefundId())) {
            return;
        }
        boolean isNews = !ShipmentStatus.REFUND_COMPLETED.equals(request.getStatus());
        request.setStatus(succeeded ? ShipmentStatus.REFUND_COMPLETED : ShipmentStatus.REFUND_FAILED);
        returns.save(request);
        if (succeeded && isNews) {
            String account = orders.get(request.getOrderId()).getPaymentDetail();
            notifier.order(request.getCustomerId(), request.getOrderId(), "Refund completed",
                    OrderRefunds.rupees(amount(request.getRazorpayRefundAmount())) + " for " + request.getProductName()
                            + " was sent back to " + (account == null ? "the account you paid with" : "your " + account)
                            + ". Your bank may need a few days to show it. Reference: " + refundId + ".");
        }
    }

    /** All refunds of one order together can never exceed what the order cost. */
    private BigDecimal requireAffordable(ReturnRequest request, ShopOrder order) {
        BigDecimal wanted = amount(request.getRefundAmount());
        BigDecimal given = returns.findByOrderId(order.getId()).stream()
                .filter(other -> !other.getId().equals(request.getId()) && isRefundStarted(other))
                .map(other -> amount(other.getRefundAmount())).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (wanted.signum() <= 0) {
            throw conflict("This return has no refund amount.");
        }
        if (Set.of(ShipmentStatus.CANCELLED, ShipmentStatus.REFUNDED).contains(order.getStatus())) {
            throw conflict("Order " + order.getId() + " is already " + order.getStatus() + ".");
        }
        BigDecimal limit = paidFor(order);
        if (wanted.add(given).compareTo(limit) > 0) {
            throw conflict("₹" + given.toPlainString() + " of this order is already refunded, so ₹"
                    + wanted.toPlainString() + " more would exceed the ₹" + limit.toPlainString() + " paid for it.");
        }
        return wanted;
    }

    /** Less than the total when an order was only partially paid. Cash and older orders record no parts. */
    public static BigDecimal paidFor(ShopOrder order) {
        if (order.getWalletAmountUsed() == null || order.getRazorpayAmountPaid() == null) {
            return order.getTotal();
        }
        BigDecimal paid = order.getWalletAmountUsed().add(order.getRazorpayAmountPaid());
        return paid.signum() > 0 ? paid.min(order.getTotal()) : order.getTotal();
    }

    private BigDecimal onlineShare(ReturnRequest request, ShopOrder order, BigDecimal due, boolean isRetry) {
        BigDecimal paidOnline = amount(order.getRazorpayAmountPaid());
        if (paidOnline.signum() <= 0 || order.getRazorpayPaymentId() == null || order.getRazorpayPaymentId().isBlank()) {
            return BigDecimal.ZERO;
        }
        BigDecimal alreadyBack = returns.findByOrderId(order.getId()).stream()
                .filter(other -> !other.getId().equals(request.getId()) && isRefundStarted(other))
                .map(other -> amount(other.getRazorpayRefundAmount())).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal share = isRetry ? due
                : due.multiply(paidOnline).divide(paidFor(order), 2, RoundingMode.HALF_UP).min(due);
        return share.min(paidOnline.subtract(alreadyBack).max(BigDecimal.ZERO));
    }

    private void settleOrder(ShopOrder order, ReturnRequest saved) {
        BigDecimal refunded = returns.findByOrderId(order.getId()).stream()
                .filter(ReturnRefundService::isRefundStarted)
                .map(request -> amount(request.getRefundAmount())).reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean isAll = refunded.compareTo(order.getTotal()) >= 0;
        order.setPaymentStatus(isAll ? "Refunded" : "Partially Refunded");
        history.change(order, isAll ? ShipmentStatus.REFUNDED : order.getStatus(), "Store",
                "Refunded ₹" + saved.getRefundAmount().toPlainString() + " for return " + saved.getId() + ".");
    }

    private static boolean isRefundStarted(ReturnRequest request) {
        return SETTLED.contains(request.getStatus()) || ShipmentStatus.REFUND_FAILED.equals(request.getStatus());
    }

    private static String refundMessage(BigDecimal online, BigDecimal toWallet, ReturnRequest request) {
        String parts = online.signum() == 0 ? "₹" + toWallet.toPlainString() + " was added to your ReeVibes wallet"
                : "₹" + online.toPlainString() + " is on its way to the account you paid with"
                + (toWallet.signum() == 0 ? "" : " and ₹" + toWallet.toPlainString() + " was added to your wallet");
        return parts + " for " + request.getProductName() + ". Reference: " + request.getRefundTransactionId() + ".";
    }

    private static int units(ReturnRequest request) {
        return request.getQty() == null || request.getQty() < 1 ? 1 : request.getQty();
    }

    private static BigDecimal amount(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    /** The same lock covers the whole order, so two refunds cannot both pass the limit. */
    private ReturnRequest lock(String id) {
        jdbc.queryForList("""
                SELECT o.id FROM public.shop_orders o JOIN public.return_requests r ON r.order_id = o.id
                WHERE r.id = ? FOR UPDATE OF o
                """, id);
        return returns.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Return not found."));
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not write return details", e);
        }
    }

    private static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }
}
