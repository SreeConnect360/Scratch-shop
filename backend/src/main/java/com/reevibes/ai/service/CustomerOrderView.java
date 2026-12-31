package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/** An order or a return as its customer sees it: every step and address, without how the store ships. */
@Component
public class CustomerOrderView {

    /** One line of the tracking list, newest first. The time is null when the courier wrote none. */
    public record Event(Instant at, String title, String place) {
    }

    /** Where the money of a cancelled order is. Its reason for waiting is the store's business. */
    public record Refund(String status, BigDecimal amount, String to, String reference, Instant startedAt, Instant doneAt) {
    }

    private static final List<String> STORE_ONLY = List.of("shiprocketOrderId", "shiprocketShipmentId", "manifestUrl",
            "labelUrl", "invoiceUrl", "pickupLocation", "razorpaySignature", "scansJson", "statusHistoryJson",
            "awbCode", "refundDetailsJson", "shipToJson", "ownCourier", "refundStatus", "refundAmount", "refundTo",
            "refundReference", "refundAttempt", "refundProblem", "refundStartedAt", "refundDoneAt");
    private static final List<String> STORE_ONLY_RETURN = List.of("shiprocketReturnOrderId",
            "shiprocketReturnShipmentId", "returnLabelUrl", "returnScansJson");
    private static final Map<String, String> TITLES = Map.ofEntries(
            Map.entry(ShipmentStatus.CONFIRMED, "Order confirmed"),
            Map.entry(ShipmentStatus.READY, "Packed and ready for the courier"),
            Map.entry(ShipmentStatus.SHIPPED, "Shipped"),
            Map.entry(ShipmentStatus.OUT_FOR_DELIVERY, "Out for delivery"),
            Map.entry(ShipmentStatus.DELIVERED, "Delivered"),
            Map.entry(ShipmentStatus.RETURNING, "On its way back to us"),
            Map.entry(ShipmentStatus.RETURNED, "Back at our warehouse"),
            Map.entry(ShipmentStatus.CANCELLED, "Order cancelled"),
            Map.entry(ShipmentStatus.REFUNDED, "Refunded"));

    private final ObjectMapper json;

    public CustomerOrderView(ObjectMapper json) {
        this.json = json;
    }

    public Map<String, Object> of(ShopOrder order) {
        Map<String, Object> view = fieldsOf(order, STORE_ONLY);
        boolean hasParcel = order.getShiprocketOrderId() != null && !order.getShiprocketOrderId().isBlank();
        if (!hasParcel && !order.isOwnCourier()) {
            // Orders from before live tracking carry example numbers.
            view.put("trackingNumber", null);
            view.put("courierPartner", null);
        } else if (order.getCourierPartner() != null) {
            view.put("courierPartner", withoutAgent(order.getCourierPartner()));
        }
        if (ShipmentStatus.SHIPMENT_CANCELLED.equals(order.getStatus())) {
            // The store is arranging a new parcel; the order itself still stands.
            view.put("status", ShipmentStatus.CONFIRMED);
        }
        view.put("placedAt", moment(order.getOrderDate()));
        view.put("deliveredAt", moment(order.getDeliveryDate()));
        view.put("expectedDate", CourierDates.day(order.getEstimatedDeliveryDate()).map(Object::toString).orElse(null));
        view.put("deliverTo", DeliveryAddress.of(order, json));
        view.put("events", eventsOf(order));
        view.put("refund", refundOf(order));
        return view;
    }

    private static Refund refundOf(ShopOrder order) {
        if (order.getRefundStatus() == null) {
            return null;
        }
        // The customer has nothing to do while Razorpay is asked again, so it counts as on its way.
        String status = OrderRefunds.PENDING.equals(order.getRefundStatus()) ? OrderRefunds.PROCESSING : order.getRefundStatus();
        return new Refund(status, order.getRefundAmount(), order.getRefundTo(),
                OrderRefunds.PENDING.equals(order.getRefundStatus()) ? null : order.getRefundReference(),
                moment(order.getRefundStartedAt()), moment(order.getRefundDoneAt()));
    }

    private static String withoutAgent(String text) {
        return text.replaceAll("(?i)shiprocket", "courier");
    }

    public Map<String, Object> of(ReturnRequest request) {
        Map<String, Object> view = fieldsOf(request, STORE_ONLY_RETURN);
        List<Event> events = new ArrayList<>(scans(request.getReturnScansJson()));
        events.add(new Event(moment(request.getCreatedAt()), "Return requested", null));
        view.put("requestedAt", moment(request.getCreatedAt()));
        view.put("events", newestFirst(events));
        return view;
    }

    private List<Event> eventsOf(ShopOrder order) {
        List<Event> events = new ArrayList<>();
        events.add(new Event(moment(order.getOrderDate()), "Order placed", null));
        String last = null;
        for (Map<String, Object> entry : list(order.getStatusHistoryJson())) {
            String title = TITLES.get(String.valueOf(entry.get("newStatus")));
            if (title != null && !title.equals(last)) {
                events.add(new Event(CourierDates.moment(text(entry, "timestamp"), ZoneId.systemDefault()).orElse(null), title, null));
                last = title;
            }
        }
        events.addAll(scans(order.getScansJson()));
        return newestFirst(events);
    }

    private List<Event> scans(String saved) {
        return list(saved).stream().map(scan -> {
            String title = Stream.of(text(scan, "activity"), text(scan, "sr-status-label"), text(scan, "status"))
                    .filter(found -> found != null && !"NA".equalsIgnoreCase(found)).findFirst().orElse("Parcel update");
            String place = text(scan, "location");
            return new Event(CourierDates.moment(text(scan, "date"), CourierDates.INDIA).orElse(null),
                    withoutAgent(title), place == null || "NA".equalsIgnoreCase(place) ? null : place);
        }).toList();
    }

    private static List<Event> newestFirst(List<Event> events) {
        return events.stream().sorted(Comparator.comparing(Event::at, Comparator.nullsFirst(Comparator.<Instant>naturalOrder())).reversed()).toList();
    }

    private Map<String, Object> fieldsOf(Object record, List<String> hidden) {
        Map<String, Object> fields = new LinkedHashMap<>(json.convertValue(record, new TypeReference<Map<String, Object>>() { }));
        hidden.forEach(fields::remove);
        return fields;
    }

    private List<Map<String, Object>> list(String saved) {
        if (saved == null || saved.isBlank()) {
            return List.of();
        }
        try {
            return json.readValue(saved, new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            return List.of();
        }
    }

    private static Instant moment(LocalDateTime time) {
        return time == null ? null : time.atZone(ZoneId.systemDefault()).toInstant();
    }

    private static String text(Map<String, Object> entry, String key) {
        Object value = entry.get(key);
        return value == null || value.toString().isBlank() ? null : value.toString().trim();
    }
}
