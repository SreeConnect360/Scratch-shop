package com.reevibes.ai.controller;

import com.reevibes.ai.service.ShareImages;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.time.Duration;
import java.util.List;

/** Read by WhatsApp and other apps when they show a shared link, and by the phone app when it shares a product. */
@RestController
public class ShareImageController {

    private static final Duration KEEP = Duration.ofDays(1);

    private final ShareImages images;
    private final JdbcTemplate jdbc;

    public ShareImageController(ShareImages images, JdbcTemplate jdbc) {
        this.images = images;
        this.jdbc = jdbc;
    }

    @GetMapping("/api/products/{id}/share.jpg")
    public ResponseEntity<byte[]> picture(@PathVariable String id, @RequestParam(defaultValue = "wide") String shape) {
        List<String> photo = jdbc.queryForList("""
                SELECT image FROM public.admin_product_catalog
                WHERE id = ? AND upper(coalesce(status, 'PUBLISHED')) = 'PUBLISHED' AND upper(coalesce(visibility, 'VISIBLE')) = 'VISIBLE'
                """, String.class, id);
        if (photo.isEmpty() || photo.get(0) == null || !photo.get(0).startsWith("https://")) {
            return ResponseEntity.notFound().build();
        }
        String address = photo.get(0);
        return images.of(address, "tall".equals(shape) ? ShareImages.Shape.TALL : ShareImages.Shape.WIDE)
                .map(picture -> ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                        .cacheControl(CacheControl.maxAge(KEEP).cachePublic()).body(picture))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.FOUND).location(URI.create(address)).build());
    }
}
