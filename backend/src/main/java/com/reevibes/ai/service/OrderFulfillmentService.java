package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.PlatformUser;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.PlatformUserRepository;
import com.reevibes.ai.repository.ShopOrderRepository;
import com.reevibes.ai.security.ApiException;
import jakarta.persistence.EntityManager;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Moves an order from "placed" to "delivered". It only moves when Shiprocket has really accepted the step. */
@Service
public class OrderFulfillmentService {

    /** What the confirm screen shows, so the owner can correct it before it goes to Shiprocket. */
    public record Draft(DeliveryAddress address, List<String> missing, String email, boolean cashOnDelivery,
                        ShiprocketService.Parcel parcel) {
    }

    private static final String REFUND_FAILED = "Refund Failed";
    private static final Set<String> CONFIRMABLE = Set.of("processing", "pending", "pending approval", "placed",
            "order placed", "accepted", "shipment cancelled");
    private static final Set<String> MANUAL_STATUSES = Set.of(ShipmentStatus.READY, ShipmentStatus.SHIPPED,
            ShipmentStatus.OUT_FOR_DELIVERY, ShipmentStatus.DELIVERED, ShipmentStatus.RETURNED);

    private final ShopOrderRepository orders;
    private final PlatformUserRepository users;
    private final CheckoutService checkout;
    private final ShiprocketService shiprocket;
    private final RazorpayClient razorpay;
    private final OrderHistory history;
    private final CustomerNotifier notifier;
    private final JdbcTemplate jdbc;
    private final EntityManager entities;
    private final ObjectMapper json;

    public OrderFulfillmentService(ShopOrderRepository orders, PlatformUserRepository users, CheckoutService checkout,
                                   ShiprocketService shiprocket, RazorpayClient razorpay, OrderHistory history,
                                   CustomerNotifier notifier, JdbcTemplate jdbc, EntityManager entities,
                                   ObjectMapper json) {
        this.orders = orders;
        this.users = users;
        this.checkout = checkout;
        this.shiprocket = shiprocket;
        this.razorpay = razorpay;
        this.history = history;
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.entities = entities;
        this.json = json;
    }

    public ShopOrder get(String id) {
        return orders.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found."));
    }

    public Draft draft(String id) {
        ShopOrder order = get(id);
        DeliveryAddress address = DeliveryAddress.parse(order.getAddress(), json);
        return new Draft(address, address.missing(), emailOf(order.getUserId()),
                ShiprocketPayloads.isCashOnDelivery(order), ShiprocketService.Parcel.DEFAULT);
    }

    /** Sends the order to Shiprocket's "New" list. If Shiprocket refuses it, nothing here changes. */
    @Transactional
    public ShopOrder confirm(String id, Map<String, Object> corrections) {
        ShopOrder order = lock(id);
        boolean isSentAgain = ShipmentStatus.SHIPMENT_CANCELLED.equals(order.getStatus());
        if (order.getShiprocketOrderId() != null && !order.getShiprocketOrderId().isBlank() && !isSentAgain) {
            return order;
        }
        if (!CONFIRMABLE.contains(order.getStatus().toLowerCase(Locale.ROOT))) {
            throw conflict("An order that is " + order.getStatus() + " cannot be sent to Shiprocket.");
        }
        DeliveryAddress address = DeliveryAddress.parse(order.getAddress(), json).with(corrections).requireComplete();
        String email = emailOf(order.getUserId());
        if (email == null) {
            throw conflict("This customer's account has no email address, which Shiprocket needs.");
        }
        // Shiprocket keeps the number of a cancelled shipment, so a second attempt gets its own.
        long cancelled = history.count(order, ShipmentStatus.SHIPMENT_CANCELLED);
        String reference = isSentAgain ? order.getId() + "-" + (cancelled + 1) : order.getId();
        ShiprocketService.Registration registered = shiprocket.createOrder(order, reference,
                checkout.readItems(order.getItemsJson()), address, email, parcelFrom(corrections));

        order.setAddress(address.asText());
        order.setShiprocketOrderId(registered.orderId());
        order.setShiprocketShipmentId(registered.shipmentId());
        // Older versions stored example tracking numbers; a new shipment has none yet.
        order.setTrackingNumber(null);
        order.setAwbCode(null);
        order.setCourierPartner(null);
        order.setEstimatedDeliveryDate(null);
        order.setScansJson(null);
        order.setLabelUrl(null);
        order.setInvoiceUrl(null);
        order.setManifestUrl(null);
        order.setPickupScheduledDate(null);
        history.change(order, ShipmentStatus.CONFIRMED, "Store", "Confirmed and sent to Shiprocket.");
        notifier.order(order.getUserId(), order.getId(), "Order confirmed",
                "We are packing your order " + order.getId() + ". Tracking appears here once the courier has it.");
        return orders.save(order);
    }

    /** Reads the latest courier, tracking number and status from Shiprocket. */
    @Transactional
    public ShopOrder sync(String id) {
        ShopOrder order = lock(id);
        if (order.getShiprocketOrderId() == null || order.getShiprocketOrderId().isBlank()) {
            return order;
        }
        return apply(order, shiprocket.progress(order.getShiprocketOrderId()), "Shiprocket");
    }

    @Transactional
    public ShopOrder apply(ShopOrder order, ShiprocketService.Progress progress, String source) {
        if (progress.awb() != null) {
            order.setTrackingNumber(progress.awb());
            order.setAwbCode(progress.awb());
        }
        if (progress.courier() != null) order.setCourierPartner(progress.courier());
        if (progress.estimatedDelivery() != null) order.setEstimatedDeliveryDate(progress.estimatedDelivery());
        if (progress.scans() != null && !progress.scans().isEmpty()) order.setScansJson(write(progress.scans()));

        String status = ShipmentStatus.forOrder(progress.status(), order.getStatus());
        if (ShipmentStatus.CONFIRMED.equals(status) && order.getTrackingNumber() != null) {
            status = ShipmentStatus.READY;
        }
        if (!status.equals(order.getStatus())) {
            history.change(order, status, source, "Courier status: " + progress.status());
            if (ShipmentStatus.DELIVERED.equals(status) && ShiprocketPayloads.isCashOnDelivery(order)) {
                order.setPaymentStatus("Paid");
            }
            if (!ShipmentStatus.SHIPMENT_CANCELLED.equals(status)) {
                notifier.order(order.getUserId(), order.getId(), "Order " + status.toLowerCase(Locale.ROOT),
                        "Your order " + order.getId() + " is now: " + status + ".");
            }
        }
        return orders.save(order);
    }

    /** For parcels the owner ships without Shiprocket, or when a courier forgot to update one. */
    @Transactional
    public ShopOrder setStatusByHand(String id, String status) {
        if (!MANUAL_STATUSES.contains(status)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose one of: " + String.join(", ", MANUAL_STATUSES) + ".");
        }
        ShopOrder order = lock(id);
        if (Set.of(ShipmentStatus.CANCELLED, ShipmentStatus.REFUNDED).contains(order.getStatus())) {
            throw conflict("This order is " + order.getStatus() + " and can no longer change.");
        }
        boolean isNews = !status.equals(order.getStatus());
        history.change(order, status, "Store", "Set by hand.");
        if (isNews) {
            notifier.order(order.getUserId(), order.getId(), "Order " + status.toLowerCase(Locale.ROOT),
                    "Your order " + order.getId() + " is now: " + status + ".");
        }
        return orders.save(order);
    }

    /** Cancels here and in Shiprocket together: if Shiprocket refuses, the order stays as it was. */
    @Transactional
    public ShopOrder cancel(String id, boolean byAdmin, String reason, String note) {
        ShopOrder order = lock(id);
        if (ShipmentStatus.CANCELLED.equalsIgnoreCase(order.getStatus())) {
            return order;
        }
        if (ShipmentStatus.DELIVERED.equals(order.getStatus())) {
            throw conflict("This order was delivered. Use a return to take it back.");
        }
        checkout.cancel(order, byAdmin);
        boolean hasLiveShipment = order.getShiprocketOrderId() != null && !order.getShiprocketOrderId().isBlank()
                && !Set.of(ShipmentStatus.SHIPMENT_CANCELLED, ShipmentStatus.RETURNED).contains(order.getStatus());
        if (hasLiveShipment) {
            shiprocket.cancelOrder(order.getShiprocketOrderId());
        }
        if (reason != null && !reason.isBlank()) order.setCancelReason(reason.trim());
        if (note != null && !note.isBlank()) order.setCancelNote(note.trim());
        history.change(order, ShipmentStatus.CANCELLED, byAdmin ? "Store" : "Customer",
                reason == null || reason.isBlank() ? "Order cancelled." : reason.trim());
        return orders.save(order);
    }

    /** Returns the online payment of a cancelled order. The wallet part went back when it was cancelled. */
    @Transactional
    public ShopOrder refundCancelled(String id) {
        ShopOrder order = lock(id);
        BigDecimal online = order.getRazorpayAmountPaid() == null ? BigDecimal.ZERO : order.getRazorpayAmountPaid();
        if (!ShipmentStatus.CANCELLED.equalsIgnoreCase(order.getStatus())) {
            throw conflict("Cancel the order first, then refund it.");
        }
        if ("Refunded".equalsIgnoreCase(order.getPaymentStatus())) {
            return order;
        }
        if (online.signum() <= 0 || order.getRazorpayPaymentId() == null) {
            throw conflict("This order has no online payment to refund.");
        }
        // A refund the bank refused needs a new key, or Razorpay would answer with the refused one again.
        String attempt = REFUND_FAILED.equals(order.getPaymentStatus()) ? order.getRefundDetailsJson() : "cancelled";
        RazorpayClient.Refund refund = razorpay.refund(order.getRazorpayPaymentId(), online,
                order.getId() + "-" + attempt, Map.of("order_id", order.getId()));
        order.setPaymentStatus("Refunded");
        order.setRefundDetailsJson(write(Map.of("refundId", refund.id(), "amount", online)));
        notifier.order(order.getUserId(), order.getId(), "Refund sent", "₹" + online.toPlainString() + " for order "
                + order.getId() + " is on its way to the account you paid with. Reference: " + refund.id() + ".");
        return orders.save(order);
    }

    @Transactional
    public void refundFailed(String orderId, String refundId) {
        orders.findById(orderId).ifPresent(order -> {
            order.setPaymentStatus(REFUND_FAILED);
            order.setRefundDetailsJson(refundId);
            orders.save(order);
        });
    }

    public String labelUrl(String id) {
        return shiprocket.labelUrl(requireShipment(get(id).getShiprocketShipmentId()));
    }

    /** Null when Shiprocket has no invoice; the caller then shows the store's own receipt. */
    public String shiprocketInvoiceUrl(ShopOrder order) {
        return order.getShiprocketOrderId() == null || order.getShiprocketOrderId().isBlank()
                || order.getTrackingNumber() == null ? null : shiprocket.invoiceUrl(order.getShiprocketOrderId());
    }

    public List<Map<String, Object>> items(ShopOrder order) {
        return checkout.readItems(order.getItemsJson());
    }

    String emailOf(String userId) {
        return users.findById(userId).map(PlatformUser::getEmail).filter(email -> !email.isBlank()).orElse(null);
    }

    static ShiprocketService.Parcel parcelFrom(Map<String, Object> values) {
        ShiprocketService.Parcel standard = ShiprocketService.Parcel.DEFAULT;
        return new ShiprocketService.Parcel(number(values, "weight", standard.weight()),
                number(values, "length", standard.length()), number(values, "breadth", standard.breadth()),
                number(values, "height", standard.height()));
    }

    private static double number(Map<String, Object> values, String key, double standard) {
        Object value = values == null ? null : values.get(key);
        try {
            return value == null || value.toString().isBlank() ? standard : Double.parseDouble(value.toString());
        } catch (NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The parcel " + key + " must be a number.");
        }
    }

    private static String requireShipment(String shipmentId) {
        if (shipmentId == null || shipmentId.isBlank()) {
            throw conflict("Confirm the order first, so Shiprocket has it.");
        }
        return shipmentId;
    }

    /** Two clicks on "confirm" wait for each other, so only one shipment is made. */
    private ShopOrder lock(String id) {
        jdbc.queryForList("SELECT id FROM public.shop_orders WHERE id = ? FOR UPDATE", id);
        ShopOrder order = get(id);
        // The sign-in check may have loaded the order before the lock was free.
        entities.refresh(order);
        return order;
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not write order details", e);
        }
    }

    private static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }
}
