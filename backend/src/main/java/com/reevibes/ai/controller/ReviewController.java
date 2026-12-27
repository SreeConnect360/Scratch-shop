package com.reevibes.ai.controller;

import com.reevibes.ai.model.ProductReview;
import com.reevibes.ai.security.SessionPrincipal;
import com.reevibes.ai.service.CustomerPhotos;
import com.reevibes.ai.service.ProductReviewService;
import com.reevibes.ai.service.SyncService;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

/** Reviews by people who received the piece, and the photos customers send. */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class ReviewController {

    public record Draft(String productId, Integer rating, String comment, List<String> photos) {
    }

    private final ProductReviewService reviews;
    private final CustomerPhotos photos;
    private final SyncService sync;

    public ReviewController(ProductReviewService reviews, CustomerPhotos photos, SyncService sync) {
        this.reviews = reviews;
        this.photos = photos;
        this.sync = sync;
    }

    @GetMapping("/reviews/mine")
    public List<ProductReviewService.Purchase> mine(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal customer) {
        return reviews.purchases(customer.userId());
    }

    @PostMapping("/reviews")
    public ProductReview save(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal customer,
                              @RequestBody Draft draft) {
        ProductReview saved = reviews.save(customer, draft.productId(), draft.rating(), draft.comment(), draft.photos());
        sync.bumpVersion();
        return saved;
    }

    /** The random id is only known from a review or a return that shows the photo. */
    @GetMapping("/photos/{photoId}")
    public ResponseEntity<byte[]> photo(@PathVariable UUID photoId) {
        return photos.find(photoId).map(bytes -> ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                        .header("X-Content-Type-Options", "nosniff")
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic().immutable()).body(bytes))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
