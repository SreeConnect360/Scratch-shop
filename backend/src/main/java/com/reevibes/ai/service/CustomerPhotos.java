package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Photos customers add to a review or a return. */
@Service
public class CustomerPhotos {

    public static final String PATH = "/api/photos/";
    private static final int MAX_PHOTOS = 4;
    private static final int MAX_UPLOAD = 4_000_000;
    private static final Pattern SAVED = Pattern.compile("(?:https?://[^/\\s]+)?" + PATH + "([0-9a-f-]{36})");

    private final JdbcTemplate jdbc;

    public CustomerPhotos(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Takes new photos as data addresses and already saved ones by their path. Returns the paths to store. */
    public List<String> save(String ownerId, List<?> photos) {
        if (photos == null) {
            return List.of();
        }
        if (photos.size() > MAX_PHOTOS) {
            throw refused("You can add up to " + MAX_PHOTOS + " photos.");
        }
        List<String> paths = new ArrayList<>();
        for (Object photo : photos) {
            String text = String.valueOf(photo);
            Matcher saved = SAVED.matcher(text);
            paths.add(saved.matches() ? keep(ownerId, saved.group(1)) : add(ownerId, text));
        }
        return paths;
    }

    /** Removes photos that a review no longer shows. */
    public void forget(String ownerId, List<String> paths) {
        for (String path : paths) {
            Matcher saved = SAVED.matcher(path);
            if (saved.matches()) {
                jdbc.update("DELETE FROM private.customer_photos WHERE id = ?::uuid AND owner_id = ?", saved.group(1), ownerId);
            }
        }
    }

    /** A photo and whether everyone may see it. Photos in a return, or in a review not yet approved, are private. */
    public record Photo(byte[] bytes, String ownerId, boolean isPublic) {
    }

    public Optional<Photo> find(UUID id) {
        return jdbc.query("""
                SELECT p.bytes, p.owner_id, EXISTS (
                    SELECT 1 FROM public.product_reviews r
                    WHERE r.user_id = p.owner_id AND lower(r.status) = 'approved' AND strpos(r.images, p.id::text) > 0)
                FROM private.customer_photos p WHERE p.id = ?
                """, (row, i) -> new Photo(row.getBytes(1), row.getString(2), row.getBoolean(3)), id)
                .stream().findFirst();
    }

    private String keep(String ownerId, String id) {
        Integer own = jdbc.queryForObject("SELECT count(*) FROM private.customer_photos WHERE id = ?::uuid AND owner_id = ?",
                Integer.class, id, ownerId);
        if (own == null || own == 0) {
            throw refused("A photo could not be found. Please add it again.");
        }
        return PATH + id;
    }

    private String add(String ownerId, String dataAddress) {
        int comma = dataAddress.indexOf(',');
        if (!dataAddress.startsWith("data:image/") || comma < 0 || dataAddress.length() > MAX_UPLOAD * 4L / 3 + 100) {
            throw refused("Please choose JPG or PNG photos below 4 MB.");
        }
        byte[] upload;
        try {
            upload = Base64.getDecoder().decode(dataAddress.substring(comma + 1));
        } catch (IllegalArgumentException e) {
            throw refused("A photo could not be read. Please choose another one.");
        }
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO private.customer_photos (id, owner_id, bytes) VALUES (?, ?, ?)",
                id, ownerId, PhotoCleaner.clean(upload));
        return PATH + id;
    }

    static ApiException refused(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
