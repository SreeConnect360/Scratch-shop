package com.reevibes.ai.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Draws the share pictures ahead of time, one after the other. On the small computer the shop runs on, the first one
 * takes several seconds, and apps that show a link do not wait that long.
 */
@Component
public class ShareImageWarmer {

    private static final int NEWEST = ShareImages.KEPT / ShareImages.Shape.values().length;
    private static final long PAUSE_MS = 1_500;

    private final ShareImages images;
    private final JdbcTemplate jdbc;

    public ShareImageWarmer(ShareImages images, JdbcTemplate jdbc) {
        this.images = images;
        this.jdbc = jdbc;
    }

    @Scheduled(initialDelayString = "${app.share-images.first-ms:60000}", fixedDelayString = "${app.share-images.interval-ms:1800000}")
    public void prepare() {
        List<String> photos = jdbc.queryForList("""
                SELECT image FROM public.admin_product_catalog
                WHERE image LIKE 'https://%' AND upper(coalesce(status, 'PUBLISHED')) = 'PUBLISHED'
                  AND upper(coalesce(visibility, 'VISIBLE')) = 'VISIBLE'
                ORDER BY created_at DESC NULLS LAST LIMIT ?
                """, String.class, NEWEST);
        for (String photo : photos) {
            for (ShareImages.Shape shape : ShareImages.Shape.values()) {
                if (images.isReady(photo, shape)) {
                    continue;
                }
                images.of(photo, shape);
                try {
                    // Leaves room for customers in between.
                    Thread.sleep(PAUSE_MS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }
}
