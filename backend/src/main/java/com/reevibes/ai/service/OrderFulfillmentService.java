package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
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

import java.time.LocalDateTime;
import java.util.ArrayList;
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

    /** A parcel the store hands to a courier itself. */
    public record OwnParcel(String courier, String trackingNumber, String trackingUrl) {
    }

    private static final String COURIER_CANCELLED = "The courier could not take this order";
    private static final int MAX_REASON = 300;
    private static final int MAX_COURIER_NAME = 60;
    private static final int MAX_NOTE = 200;
    private static final Set<String> CONFIRMABLE = Set.of("processing", "pending", "pending approval", "placed",
            "order placed", "accepted", "shipment cancelled");
    private static final Set<String> MANUAL_STATUSES = Set.of(ShipmentStatus.READY, ShipmentStatus.SHIPPED,
            ShipmentStatus.OUT_FOR_DELIVERY, ShipmentStatus.DELIVERED, ShipmentStatus.RETURNED);

    private final ShopOrderRepository orders;
    private final PlatformUserRepository users;
    private final CheckoutService checkout;
    private final ShiprocketService shiprocket;
    private final OrderRefunds refunds;
    private final OrderHistory history;
    private final CustomerNotifier notifier;
    private final JdbcTemplate jdbc;
    private final EntityManager entities;
    private final ObjectMapper json;

    public OrderFulfillmentService(ShopOrderRepository orders, PlatformUserRepository users, CheckoutService checkout,
                                   ShiprocketService shiprocket, OrderRefunds refunds, OrderHistory history,
                                   CustomerNotifier notifier, JdbcTemplate jdbc, EntityManager entities,
                                   ObjectMapper json) {
        this.orders = orders;
        this.users = users;
        this.checkout = checkout;
        this.shiprocket = shiprocket;
        this.refunds = refunds;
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
        DeliveryAddress address = DeliveryAddress.of(order, json);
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
        if (order.isOwnCourier()) {
            throw conflict("This order already travels with " + order.getCourierPartner() + ".");
        }
        if (!CONFIRMABLE.contains(order.getStatus().toLowerCase(Locale.ROOT))) {
            throw conflict("An order that is " + order.getStatus() + " cannot be sent to Shiprocket.");
        }
        DeliveryAddress address = DeliveryAddress.of(order, json).with(corrections).requireComplete();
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
        order.setShipToJson(write(address));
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
        if (ShipmentStatus.SHIPMENT_CANCELLED.equals(status) && !status.equals(order.getStatus())) {
            return end(order, false, source, COURIER_CANCELLED, null);
        }
        if (ShipmentStatus.CONFIRMED.equals(status) && order.getTrackingNumber() != null) {
            status = ShipmentStatus.READY;
        }
        if (!status.equals(order.getStatus())) {
            history.change(order, status, source, "Courier status: " + progress.status());
            if (ShipmentStatus.DELIVERED.equals(status) && ShiprocketPayloads.isCashOnDelivery(order)) {
                order.setPaymentStatus("Paid");
            }
            announce(order, status);
        }
        return orders.save(order);
    }

    /** For parcels sent with a courier the store booked itself: Delhivery, Xpressbees, the post office or any other. */
    @Transactional
    public ShopOrder shipWith(String id, OwnParcel parcel) {
        ShopOrder order = lock(id);
        if (order.getShiprocketOrderId() != null && !order.getShiprocketOrderId().isBlank()
                && !ShipmentStatus.SHIPMENT_CANCELLED.equals(order.getStatus())) {
            throw conflict("This order is already in Shiprocket.");
        }
        if (!order.isOwnCourier() && !CONFIRMABLE.contains(order.getStatus().toLowerCase(Locale.ROOT))) {
            throw conflict("An order that is " + order.getStatus() + " cannot be sent.");
        }
        String courier = cut(parcel.courier(), MAX_COURIER_NAME);
        String number = parcel.trackingNumber() == null ? "" : parcel.trackingNumber().trim();
        if (courier.isEmpty() || !number.matches("[A-Za-z0-9/_-]{3,60}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the courier and its tracking number.");
        }
        boolean isFirst = !order.isOwnCourier();
        order.setOwnCourier(true);
        order.setShiprocketOrderId(null);
        order.setShiprocketShipmentId(null);
        order.setCourierPartner(courier);
        order.setTrackingNumber(number);
        order.setAwbCode(number);
        order.setTrackingUrl(webAddress(parcel.trackingUrl()));
        if (isFirst) {
            history.change(order, ShipmentStatus.SHIPPED, "Store", "Sent with " + courier + ".");
            notifier.order(order.getUserId(), order.getId(), "Order shipped", "Your order " + order.getId()
                    + " is with " + courier + ". Tracking number: " + number + ".");
        }
        return orders.save(order);
    }

    /** What the owner knows about a parcel no courier reports on: its status, where it is, or both. */
    @Transactional
    public ShopOrder setStatusByHand(String id, String status, String place, String note) {
        if (!MANUAL_STATUSES.contains(status)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose one of: " + String.join(", ", MANUAL_STATUSES) + ".");
        }
        ShopOrder order = lock(id);
        if (Set.of(ShipmentStatus.CANCELLED, ShipmentStatus.REFUNDED).contains(order.getStatus())) {
            throw conflict("This order is " + order.getStatus() + " and can no longer change.");
        }
        String where = cut(place, MAX_NOTE);
        String what = cut(note, MAX_NOTE);
        if (!where.isEmpty() || !what.isEmpty()) {
            addScan(order, what.isEmpty() ? status : what, where);
        }
        if (!status.equals(order.getStatus())) {
            history.change(order, status, "Store", "Set by hand.");
            if (ShipmentStatus.DELIVERED.equals(status) && ShiprocketPayloads.isCashOnDelivery(order)) {
                order.setPaymentStatus("Paid");
            }
            announce(order, status);
        } else if (!where.isEmpty() || !what.isEmpty()) {
            notifier.order(order.getUserId(), order.getId(), "Your parcel is on its way", "Order " + order.getId() + ": "
                    + (what.isEmpty() ? status : what) + (where.isEmpty() ? "" : ", " + where) + ".");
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
        return end(order, byAdmin, byAdmin ? "Store" : "Customer", reason, note);
    }

    /** The one way an order ends early: pieces back on sale, parcel stopped, customer told and paid back. */
    private ShopOrder end(ShopOrder order, boolean byAdmin, String source, String reason, String note) {
        boolean isByCustomer = "Customer".equals(source);
        boolean isByCourier = !byAdmin && !isByCustomer;
        checkout.cancel(order, !isByCustomer);
        boolean hasLiveShipment = order.getShiprocketOrderId() != null && !order.getShiprocketOrderId().isBlank()
                && !Set.of(ShipmentStatus.SHIPMENT_CANCELLED, ShipmentStatus.RETURNED).contains(order.getStatus());
        if (hasLiveShipment && !isByCourier) {
            shiprocket.cancelOrder(order.getShiprocketOrderId());
        }
        String why = cut(reason, MAX_REASON);
        if (!why.isEmpty()) order.setCancelReason(why);
        if (note != null && !note.isBlank()) order.setCancelNote(cut(note, MAX_REASON));
        history.change(order, ShipmentStatus.CANCELLED, source, why.isEmpty() ? "Order cancelled." : why);
        if (!isByCustomer) {
            notifier.order(order.getUserId(), order.getId(), "Order cancelled", "Your order " + order.getId()
                    + " was cancelled" + (why.isEmpty() ? "." : ": " + why + "."));
        }
        refunds.start(order);
        return orders.save(order);
    }

    /** For orders cancelled before refunds went by themselves, and for refunds that did not go through. */
    @Transactional
    public ShopOrder refundCancelled(String id) {
        ShopOrder order = lock(id);
        if (!ShipmentStatus.CANCELLED.equalsIgnoreCase(order.getStatus())) {
            throw conflict("Cancel the order first, then refund it.");
        }
        if ("Refunded".equalsIgnoreCase(order.getPaymentStatus())) {
            return order;
        }
        refunds.push(order);
        return orders.save(order);
    }

    private void announce(ShopOrder order, String status) {
        notifier.order(order.getUserId(), order.getId(), "Order " + status.toLowerCase(Locale.ROOT),
                "Your order " + order.getId() + " is now: " + status + ".");
    }

    private void addScan(ShopOrder order, String activity, String place) {
        List<Object> scans = new ArrayList<>(readScans(order.getScansJson()));
        scans.add(0, Map.of("date", LocalDateTime.now(CourierDates.INDIA).toString(), "activity", activity, "location", place));
        order.setScansJson(write(scans));
    }

    private List<Object> readScans(String saved) {
        try {
            return saved == null || saved.isBlank() ? List.of() : json.readValue(saved, new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            return List.of();
        }
    }

    /** Customers open it, so it has to be a real https page. */
    private static String webAddress(String typed) {
        if (typed == null || typed.isBlank()) {
            return null;
        }
        String address = typed.trim();
        if (!address.matches("https://[A-Za-z0-9.-]+\\.[A-Za-z]{2,}(/\\S*)?") || address.length() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The tracking link has to start with https://.");
        }
        return address;
    }

    private static String cut(String text, int length) {
        String clean = text == null ? "" : text.trim().replaceAll("\\s+", " ");
        return clean.length() <= length ? clean : clean.substring(0, length);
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
