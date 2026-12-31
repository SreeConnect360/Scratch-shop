package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** A lower price for the first few customers. The usual price comes back by itself when the places are gone. */
@Service
public class QuickOffers {

    /** The offer as it stands. The price is null when the piece has none. */
    public record Offer(String id, BigDecimal price, Integer limit, int used) {
        static final Offer NONE = new Offer(null, null, null, 0);
    }

    private static final int MOST_CUSTOMERS = 100_000;

    private final JdbcTemplate jdbc;

    public QuickOffers(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Starts a new offer; one that was running ends, and its orders no longer count. */
    @Transactional
    public Offer start(String productId, BigDecimal price, int customers) {
        BigDecimal usual = usualPrice(productId);
        if (price == null || price.scale() > 2 || price.signum() <= 0 || price.compareTo(usual) >= 0) {
            throw badRequest("The offer price has to be lower than " + OrderRefunds.rupees(usual) + ".");
        }
        if (customers < 1 || customers > MOST_CUSTOMERS) {
            throw badRequest("Choose for how many customers the offer is.");
        }
        Offer offer = new Offer(UUID.randomUUID().toString(), price, customers, 0);
        jdbc.update("""
                UPDATE public.admin_product_catalog
                SET offer_id = ?, offer_price = ?, offer_limit = ?, offer_used = 0, updated_at = now() WHERE id = ?
                """, offer.id(), offer.price(), offer.limit(), productId);
        return offer;
    }

    @Transactional
    public Offer end(String productId) {
        usualPrice(productId);
        jdbc.update("""
                UPDATE public.admin_product_catalog
                SET offer_id = NULL, offer_price = NULL, offer_limit = NULL, offer_used = 0, updated_at = now() WHERE id = ?
                """, productId);
        return Offer.NONE;
    }

    private BigDecimal usualPrice(String productId) {
        List<BigDecimal> found = jdbc.query("""
                SELECT price, original_price, coalesce(discount, 0) FROM public.admin_product_catalog WHERE id = ? FOR UPDATE
                """, (row, index) -> OrderPricing.sellingPrice(row.getString(1), row.getString(2), row.getInt(3)), productId);
        if (found.isEmpty() || found.get(0) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "This product was not found.");
        }
        return found.get(0);
    }

    private static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
