package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.model.ShopOrder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Changes an order's status and keeps the trail of who changed it and why. */
@Service
public class OrderHistory {

    private static final Logger log = LoggerFactory.getLogger(OrderHistory.class);

    private final ObjectMapper json;

    public OrderHistory(ObjectMapper json) {
        this.json = json;
    }

    public void change(ShopOrder order, String status, String source, String comment) {
        List<Map<String, Object>> entries = new ArrayList<>(entries(order));
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("previousStatus", order.getStatus());
        entry.put("newStatus", status);
        entry.put("timestamp", LocalDateTime.now().toString());
        entry.put("source", source);
        entry.put("comments", comment);
        if (order.getTrackingNumber() != null) entry.put("awb", order.getTrackingNumber());
        if (order.getCourierPartner() != null) entry.put("courier", order.getCourierPartner());
        entries.add(entry);
        order.setStatus(status);
        if (ShipmentStatus.DELIVERED.equals(status) && order.getDeliveryDate() == null) {
            order.setDeliveryDate(LocalDateTime.now());
        }
        try {
            order.setStatusHistoryJson(json.writeValueAsString(entries));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not write the order history", e);
        }
    }

    public long count(ShopOrder order, String status) {
        return entries(order).stream().filter(entry -> status.equals(entry.get("newStatus"))).count();
    }

    private List<Map<String, Object>> entries(ShopOrder order) {
        if (order.getStatusHistoryJson() == null || order.getStatusHistoryJson().isBlank()) {
            return List.of();
        }
        try {
            return json.readValue(order.getStatusHistoryJson(), new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            log.warn("Order {} has unreadable history; starting a new one", order.getId());
            return List.of();
        }
    }
}
