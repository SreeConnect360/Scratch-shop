package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Orders products by units sold. Only the order is shared; the numbers stay private to the store. */
@Service
public class SalesRankingService {

    private static final Logger log = LoggerFactory.getLogger(SalesRankingService.class);
    private static final int ORDERS_COUNTED = 2000;
    private static final int PRODUCTS_RANKED = 24;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public SalesRankingService(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Product ids, most sold first. Cancelled orders do not count. */
    public List<String> bestSellers() {
        List<String> orders = jdbc.queryForList("""
                SELECT items_json FROM public.shop_orders
                WHERE lower(status) NOT LIKE '%cancel%' AND items_json IS NOT NULL
                ORDER BY order_date DESC LIMIT ?
                """, String.class, ORDERS_COUNTED);
        Map<String, Integer> units = orders.stream()
                .flatMap(items -> read(items).stream())
                .filter(item -> item.get("productId") != null)
                .collect(Collectors.toMap(item -> item.get("productId").toString(), SalesRankingService::units, Integer::sum));
        return units.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue(Comparator.reverseOrder())
                        .thenComparing(Map.Entry.comparingByKey()))
                .limit(PRODUCTS_RANKED)
                .map(Map.Entry::getKey)
                .toList();
    }

    private static int units(Map<String, Object> item) {
        return item.get("qty") instanceof Number qty ? Math.max(1, qty.intValue()) : 1;
    }

    private List<Map<String, Object>> read(String items) {
        try {
            return json.readValue(items, new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            log.warn("Skipped an order whose items could not be read: {}", e.getOriginalMessage());
            return List.of();
        }
    }
}
