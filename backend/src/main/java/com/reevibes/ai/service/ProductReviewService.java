package com.reevibes.ai.service;

import com.reevibes.ai.model.ProductReview;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ProductReviewRepository;
import com.reevibes.ai.repository.ShopOrderRepository;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.SessionPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Only someone who received a piece can review it, once, and they are reminded once if they do not. */
@Service
public class ProductReviewService {

    /** A piece that reached this customer, and their review if they wrote one. */
    public record Purchase(String orderId, String productId, String name, String image, ProductReview review) {
    }

    private static final Logger log = LoggerFactory.getLogger(ProductReviewService.class);
    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private static final int MAX_COMMENT = 1000;
    private static final String APPROVED = "Approved";

    private final ProductReviewRepository reviews;
    private final ShopOrderRepository orders;
    private final CheckoutService checkout;
    private final CustomerPhotos photos;
    private final CustomerNotifier notifier;
    private final JdbcTemplate jdbc;

    public ProductReviewService(ProductReviewRepository reviews, ShopOrderRepository orders, CheckoutService checkout,
                         CustomerPhotos photos, CustomerNotifier notifier, JdbcTemplate jdbc) {
        this.reviews = reviews;
        this.orders = orders;
        this.checkout = checkout;
        this.photos = photos;
        this.notifier = notifier;
        this.jdbc = jdbc;
    }

    /** Newest order first, each piece once. */
    public List<Purchase> purchases(String userId) {
        Map<String, ProductReview> written = new LinkedHashMap<>();
        reviews.findByUserId(userId).forEach(review -> written.put(review.getProductId(), review));
        Map<String, Purchase> found = new LinkedHashMap<>();
        for (ShopOrder order : orders.findByUserIdOrderByOrderDateDesc(userId)) {
            if (ShipmentStatus.DELIVERED.equals(order.getStatus())) {
                for (Map<String, Object> item : checkout.readItems(order.getItemsJson())) {
                    String productId = String.valueOf(item.get("productId"));
                    found.putIfAbsent(productId, new Purchase(order.getId(), productId, text(item.get("name")),
                            text(item.get("image")), written.get(productId)));
                }
            }
        }
        return new ArrayList<>(found.values());
    }

    /** Writing again changes the earlier review. */
    @Transactional
    public ProductReview save(SessionPrincipal customer, String productId, Integer rating, String comment, List<?> pictures) {
        if (rating == null || rating < 1 || rating > 5) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A rating must be between 1 and 5.");
        }
        String words = comment == null ? "" : comment.trim();
        if (words.length() > MAX_COMMENT) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A review can have up to " + MAX_COMMENT + " characters.");
        }
        Purchase purchase = purchases(customer.userId()).stream()
                .filter(bought -> bought.productId().equals(productId)).findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN,
                        "You can review a piece after it has been delivered to you."));

        boolean isNew = purchase.review() == null;
        ProductReview review = isNew ? new ProductReview() : purchase.review();
        List<String> before = pathsOf(review.getImages());
        List<String> after = photos.save(customer.userId(), pictures);
        if (isNew) {
            review.setId("REV-" + UUID.randomUUID());
            review.setUserId(customer.userId());
            review.setProductId(productId);
            review.setStatus(APPROVED);
        }
        review.setUserEmail(customer.email());
        review.setUserName(nameOf(customer.userId()));
        review.setOrderId(purchase.orderId());
        review.setProductName(purchase.name());
        review.setProductImage(purchase.image());
        review.setRating(rating);
        review.setComment(words);
        review.setImages(String.join(",", after));
        review.setReviewDate(LocalDate.now(INDIA).toString());
        ProductReview saved = reviews.saveAndFlush(review);
        photos.forget(customer.userId(), before.stream().filter(path -> !after.contains(path)).toList());
        withdrawReminders(customer.userId());
        return saved;
    }

    /** A day after delivery, once per order, and never for pieces that already have a review. */
    @Scheduled(fixedDelayString = "${app.reviews.interval-ms:1800000}", initialDelayString = "${app.reviews.interval-ms:120000}")
    public void remind() {
        List<String[]> due = jdbc.query("""
                SELECT o.id, o.user_id FROM public.shop_orders o
                WHERE o.status = 'Delivered' AND o.delivery_date < now() - interval '1 day'
                  AND o.delivery_date > now() - interval '30 days'
                  AND NOT EXISTS (SELECT 1 FROM private.announced_items WHERE key = 'review:' || o.id)
                ORDER BY o.delivery_date LIMIT 100
                """, (row, i) -> new String[]{row.getString(1), row.getString(2)});
        for (String[] order : due) {
            try {
                remind(order[0], order[1]);
            } catch (RuntimeException e) {
                log.error("No review reminder for order {}", order[0], e);
            }
        }
    }

    private void remind(String orderId, String userId) {
        // Written down first, so a customer is never asked twice about the same order.
        if (jdbc.update("INSERT INTO private.announced_items (key) VALUES (?) ON CONFLICT DO NOTHING", "review:" + orderId) == 0) {
            return;
        }
        List<Purchase> open = purchases(userId).stream()
                .filter(bought -> bought.orderId().equals(orderId) && bought.review() == null).toList();
        if (open.isEmpty()) {
            return;
        }
        String title = open.size() == 1 ? "How is your " + open.get(0).name() + "?" : "How are your new pieces?";
        notifier.send(userId, CustomerNotifier.REVIEW, orderId, title,
                "Rate what you bought and add photos if you like. It helps other shoppers choose.", open.get(0).image());
    }

    /** Takes the reminder out of the bell once everything in that order has a review. */
    private void withdrawReminders(String userId) {
        List<String> open = purchases(userId).stream().filter(bought -> bought.review() == null)
                .map(Purchase::orderId).distinct().toList();
        for (String orderId : jdbc.queryForList("SELECT item_id FROM public.shop_notifications WHERE kind = 'review' AND user_id = ?",
                String.class, userId)) {
            if (!open.contains(orderId)) {
                jdbc.update("DELETE FROM public.shop_notifications WHERE kind = 'review' AND user_id = ? AND item_id = ?", userId, orderId);
            }
        }
    }

    private String nameOf(String userId) {
        return jdbc.queryForList("SELECT trim(concat(first_name, ' ', last_name)) FROM public.customer_accounts WHERE id = ?",
                String.class, userId).stream().filter(name -> name != null && !name.isBlank()).findFirst().orElse("ReeVibes customer");
    }

    private static List<String> pathsOf(String saved) {
        return saved == null || saved.isBlank() ? List.of() : Arrays.stream(saved.split(",")).map(String::trim).toList();
    }

    private static String text(Object value) {
        return value == null ? "" : value.toString();
    }
}
