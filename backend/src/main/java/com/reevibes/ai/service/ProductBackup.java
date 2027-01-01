package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * A second copy of every product, shown while the catalogue itself cannot be read. It is only ever copied from the
 * catalogue, never back, so an old copy cannot bring back sold stock or old prices.
 */
@Service
@RequiredArgsConstructor
public class ProductBackup {

    private static final Logger log = LoggerFactory.getLogger(ProductBackup.class);
    /** The table asks for a vendor; the shop's own products have none. */
    private static final String OWN_PRODUCTS = "reevibes";

    /** Stock and status come from their columns, because orders change only those. A product without a price is left out. */
    private static final String COPY = """
            INSERT INTO public.vendor_products (id, name, price, image, category, status, visibility, stock_quantity, vendor_id, full_json)
            SELECT id, name, amount, image, category, coalesce(status, 'PUBLISHED'), coalesce(visibility, 'VISIBLE'), stock_quantity, ?,
                (coalesce(nullif(raw_json, ''), '{}')::jsonb || jsonb_strip_nulls(jsonb_build_object(
                    'id', id, 'name', name, 'price', price, 'image', image, 'status', status, 'visibility', visibility,
                    'inStock', in_stock, 'stockQuantity', stock_quantity,
                    'stockPerSize', nullif(stock_per_size_json, '')::jsonb)))::text
            FROM (SELECT *, substring(replace(price, ',', '') from '[0-9]+(?:[.][0-9]+)?')::numeric AS amount
                  FROM public.admin_product_catalog) AS product
            WHERE amount IS NOT NULL AND (?::text IS NULL OR id = ?)
            ON CONFLICT (id) DO UPDATE SET name = excluded.name, price = excluded.price, image = excluded.image,
                category = excluded.category, status = excluded.status, visibility = excluded.visibility,
                stock_quantity = excluded.stock_quantity, full_json = excluded.full_json
            """;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    /** Fills in what the backup missed, for example products saved while this server was asleep. */
    @EventListener(ApplicationReadyEvent.class)
    public void copyAll() {
        copyProducts(null);
    }

    public void copy(String id) {
        copyProducts(id);
    }

    public void forget(String id) {
        jdbc.update("DELETE FROM public.vendor_products WHERE id = ?", id);
    }

    public List<Map<String, Object>> products() {
        List<Map<String, Object>> products = new ArrayList<>();
        for (String product : jdbc.queryForList("""
                SELECT full_json FROM public.vendor_products WHERE full_json IS NOT NULL AND status <> 'DELETED'
                """, String.class)) {
            try {
                products.add(json.readValue(product, new TypeReference<Map<String, Object>>() { }));
            } catch (JsonProcessingException e) {
                log.warn("A product in the backup is not readable: {}", e.getMessage());
            }
        }
        return products;
    }

    /** The catalogue is already saved at this point, so a failing backup must not stop anything. */
    private void copyProducts(String id) {
        try {
            jdbc.update(COPY, OWN_PRODUCTS, id, id);
        } catch (DataAccessException e) {
            log.error("The product backup was not updated ({}): {}", id == null ? "all products" : id, e.getMessage());
        }
    }
}
