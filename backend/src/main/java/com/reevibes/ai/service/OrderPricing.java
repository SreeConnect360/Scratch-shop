package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * What a bag costs, worked out from the catalogue and the coupons and never from the browser's figures.
 * Mirrors product-pricing.ts, bag.ts and supabase-coupons.ts in the shop: change them together, or customers are
 * asked to refresh a bag that is right. Rounding uses doubles because the browser does. Shipping is free.
 */
@Service
public class OrderPricing {

    /** The items carry the catalogue's name and price, so an order never shows what the browser made up. */
    public record Quote(BigDecimal total, List<Map<String, Object>> items, Set<String> usedCoupons) {
    }

    /** The offer is null when the piece costs its usual price. */
    private record Product(String name, BigDecimal price, String category, String type, String house, String offer) {
    }

    private record Coupon(BigDecimal discount, String type, String productType, String brand) {

        boolean fits(Product product) {
            return (productType.isEmpty() || productType.equals(product.category) || productType.equals(product.type))
                    && (brand.isEmpty() || brand.equals(product.house));
        }

        /** A "wallet" coupon pays cashback later and takes nothing off. */
        BigDecimal takenOff(BigDecimal amount) {
            return switch (type) {
                case "percentage" -> BigDecimal.valueOf(Math.round(amount.doubleValue() * discount.doubleValue() / 100));
                case "fixed" -> amount.min(discount);
                default -> BigDecimal.ZERO;
            };
        }
    }

    /** Marks a piece bought at a quick-offer price, so a cancelled order can give its place in the offer back. */
    static final String OFFER_KEY = "offerId";

    private final JdbcTemplate jdbc;

    public OrderPricing(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Fails when a piece is not in the catalogue, has no price or has an impossible quantity. */
    public Quote price(List<Map<String, Object>> items, String couponCode) {
        return price(items, couponCode, false);
    }

    /** As it was while the offers still ran: for someone who was paying when the last place in an offer went. */
    Quote priceWithFullOffers(List<Map<String, Object>> items, String couponCode) {
        return price(items, couponCode, true);
    }

    private Quote price(List<Map<String, Object>> items, String couponCode, boolean keepsFullOffers) {
        Map<String, Coupon> coupons = findCoupons(items, couponCode);
        Coupon bagCoupon = coupons.get(codeOf(couponCode));
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal eligible = BigDecimal.ZERO;
        List<Map<String, Object>> priced = new ArrayList<>();
        Set<String> used = new TreeSet<>();
        if (bagCoupon != null) {
            used.add(codeOf(couponCode));
        }
        for (Map<String, Object> item : items) {
            Product product = findProduct(item, keepsFullOffers);
            String itemCode = codeOf(item.get("appliedCoupon"));
            BigDecimal unitPrice = unitPrice(product, coupons.get(itemCode));
            if (unitPrice.compareTo(product.price) < 0) {
                used.add(itemCode);
            }
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(chargedUnits(item)));
            subtotal = subtotal.add(lineTotal);
            if (bagCoupon != null && bagCoupon.fits(product)) {
                eligible = eligible.add(lineTotal);
            }
            priced.add(described(item, product, unitPrice));
        }
        BigDecimal discount = bagCoupon == null ? BigDecimal.ZERO : bagCoupon.takenOff(eligible);
        return new Quote(subtotal.subtract(discount).max(BigDecimal.ZERO), priced, used);
    }

    /** A coupon chosen on the product page comes off each unit. */
    private static BigDecimal unitPrice(Product product, Coupon coupon) {
        return coupon == null || !coupon.fits(product) ? product.price
                : product.price.subtract(coupon.takenOff(product.price)).max(BigDecimal.ZERO);
    }

    /** Parcels are packed from the size breakdown while the shop charges by "qty"; the larger one is paid for. */
    private static int chargedUnits(Map<String, Object> item) {
        int packed = CheckoutService.unitsBySize(item).values().stream().mapToInt(Integer::intValue).sum();
        if (item.get("qty") == null) {
            return packed;
        }
        try {
            return Math.max(packed, new BigDecimal(String.valueOf(item.get("qty"))).intValueExact());
        } catch (ArithmeticException | NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "An item has an invalid quantity.");
        }
    }

    private static Map<String, Object> described(Map<String, Object> item, Product product, BigDecimal unitPrice) {
        Map<String, Object> copy = new LinkedHashMap<>(item);
        copy.put("name", product.name);
        copy.put("price", "₹" + unitPrice.stripTrailingZeros().toPlainString());
        copy.remove(OFFER_KEY);
        if (product.offer != null) {
            copy.put(OFFER_KEY, product.offer);
        }
        return copy;
    }

    private Product findProduct(Map<String, Object> item, boolean keepsFullOffers) {
        return jdbc.query("""
                        SELECT name, price, original_price, coalesce(discount, 0) AS discount, category, type,
                               coalesce(nullif(house, ''), brand) AS house, offer_id, offer_price,
                               offer_used < coalesce(offer_limit, 0) AS has_places
                        FROM public.admin_product_catalog WHERE id = ?
                        """, (row, i) -> {
                    BigDecimal offerPrice = row.getBigDecimal("offer_price");
                    BigDecimal usual = sellingPrice(row.getString("price"), row.getString("original_price"), row.getInt("discount"));
                    boolean isOffered = offerPrice != null && row.getString("offer_id") != null && usual != null
                            && offerPrice.compareTo(usual) < 0 && (keepsFullOffers || row.getBoolean("has_places"));
                    BigDecimal price = isOffered ? offerPrice : usual;
                    return new Product(row.getString("name"), price, lower(row.getString("category")),
                            lower(row.getString("type")), lower(row.getString("house")), isOffered ? row.getString("offer_id") : null);
                }, String.valueOf(item.get("productId"))).stream()
                .filter(product -> product.price != null).findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,
                        item.getOrDefault("name", "A piece in your bag") + " is not available right now. Nothing was charged."));
    }

    /** Same rule as private.selling_price: a recorded original price wins over a percentage. */
    static BigDecimal sellingPrice(String price, String original, int percent) {
        BigDecimal listed = rupees(price);
        BigDecimal recorded = rupees(original);
        boolean hasOriginal = recorded != null && recorded.signum() > 0 && recorded.compareTo(listed == null ? BigDecimal.ZERO : listed) != 0;
        if (listed == null || hasOriginal || percent < 1 || percent > 99) {
            return listed;
        }
        return BigDecimal.valueOf(Math.round(listed.doubleValue() * (1 - percent / 100.0)));
    }

    private static BigDecimal rupees(String text) {
        try {
            return text == null ? null : new BigDecimal(text.replaceAll("[^0-9.]", ""));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Coupons that work today, by code. They stay locked until the order is saved, so a last use is not given twice. */
    private Map<String, Coupon> findCoupons(List<Map<String, Object>> items, String bagCode) {
        TreeSet<String> codes = new TreeSet<>();
        codes.add(codeOf(bagCode));
        items.forEach(item -> codes.add(codeOf(item.get("appliedCoupon"))));
        codes.remove("");
        Map<String, Coupon> found = new HashMap<>();
        for (String code : codes) {
            jdbc.query("""
                    SELECT discount, type, product_type, brand FROM public.shop_coupons
                    WHERE upper(code) = ? AND active
                    AND (coalesce(expiry_date, '') IN ('', 'unlimited') OR expiry_date >= ?)
                    AND (coalesce(usage_limit, 0) <= 0 OR coalesce(used_count, 0) < usage_limit)
                    FOR UPDATE
                    """, row -> {
                found.put(code, new Coupon(row.getBigDecimal("discount"), String.valueOf(row.getString("type")),
                        lower(row.getString("product_type")), lower(row.getString("brand"))));
            }, code, LocalDate.now(ZoneOffset.UTC).toString());
        }
        return found;
    }

    private static String codeOf(Object code) {
        return code == null ? "" : code.toString().trim().toUpperCase(Locale.ROOT);
    }

    private static String lower(String text) {
        return text == null ? "" : text.trim().toLowerCase(Locale.ROOT);
    }
}
