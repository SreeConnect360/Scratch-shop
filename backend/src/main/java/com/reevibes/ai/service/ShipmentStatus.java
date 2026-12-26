package com.reevibes.ai.service;

import java.util.Locale;
import java.util.Set;

/** Translates Shiprocket's status words into the ones the store and its customers see. */
public final class ShipmentStatus {

    public static final String NEW_ORDER = "Processing";
    public static final String CONFIRMED = "Accepted";
    public static final String READY = "Ready to Ship";
    public static final String SHIPPED = "Shipped";
    public static final String OUT_FOR_DELIVERY = "Out for Delivery";
    public static final String DELIVERED = "Delivered";
    public static final String RETURNING = "Returning to Store";
    public static final String RETURNED = "Returned to Store";
    /** The parcel was cancelled in Shiprocket. The order itself is still open. */
    public static final String SHIPMENT_CANCELLED = "Shipment Cancelled";
    public static final String CANCELLED = "Cancelled";
    public static final String REFUNDED = "Refunded";

    public static final String RETURN_REQUESTED = "Return Requested";
    public static final String RETURN_APPROVED = "Return Approved";
    public static final String PICKUP_SCHEDULED = "Pickup Scheduled";
    public static final String RETURN_IN_TRANSIT = "In Transit";
    public static final String RETURN_RECEIVED = "Item Received";
    public static final String PICKUP_CANCELLED = "Pickup Cancelled";
    public static final String REFUND_PROCESSING = "Refund Processing";
    public static final String REFUND_FAILED = "Refund Failed";
    public static final String REFUND_COMPLETED = "Refund Completed";
    public static final String REJECTED = "Rejected";

    /** Late courier messages must not reopen these. */
    private static final Set<String> CLOSED_ORDERS = Set.of(CANCELLED, REFUNDED, RETURNED);
    private static final Set<String> OPEN_RETURNS = Set.of(
            RETURN_APPROVED, PICKUP_SCHEDULED, RETURN_IN_TRANSIT, PICKUP_CANCELLED);

    private ShipmentStatus() {
    }

    public static String forOrder(String courierStatus, String current) {
        String words = normalize(courierStatus);
        if (words.isEmpty() || CLOSED_ORDERS.contains(current)) return current;
        if (words.contains("RTO")) return words.contains("DELIVERED") ? RETURNED : RETURNING;
        if (DELIVERED.equals(current) || RETURNING.equals(current)) return current;
        if (words.contains("UNDELIVERED")) return current;
        if (words.contains("DELIVERED")) return DELIVERED;
        if (words.contains("CANCEL")) return SHIPMENT_CANCELLED;
        if (words.contains("OUT FOR DELIVERY")) return OUT_FOR_DELIVERY;
        if (isMoving(words)) return SHIPPED;
        boolean hasLeft = SHIPPED.equals(current) || OUT_FOR_DELIVERY.equals(current);
        return !hasLeft && isBooked(words) ? READY : current;
    }

    public static String forReturn(String courierStatus, String current) {
        String words = normalize(courierStatus);
        if (words.isEmpty() || !OPEN_RETURNS.contains(current)) return current;
        if (words.contains("UNDELIVERED")) return current;
        if (words.contains("DELIVERED")) return RETURN_RECEIVED;
        if (words.contains("CANCEL")) return PICKUP_CANCELLED;
        if (isMoving(words)) return RETURN_IN_TRANSIT;
        boolean hasLeft = RETURN_IN_TRANSIT.equals(current);
        return !hasLeft && isBooked(words) ? PICKUP_SCHEDULED : current;
    }

    private static boolean isMoving(String words) {
        return words.contains("TRANSIT") || words.contains("PICKED UP") || words.contains("OUT FOR DELIVERY")
                || words.contains("DESTINATION HUB") || words.contains("SHIPPED");
    }

    private static boolean isBooked(String words) {
        return words.contains("PICKUP") || words.contains("AWB") || words.contains("LABEL")
                || words.contains("MANIFEST") || words.contains("READY TO SHIP");
    }

    private static String normalize(String status) {
        return status == null ? "" : status.trim().toUpperCase(Locale.ROOT).replaceAll("[_-]+", " ");
    }
}
