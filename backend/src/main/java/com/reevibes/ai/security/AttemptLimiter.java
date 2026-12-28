package com.reevibes.ai.security;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** In-memory attempt counter per key. Enough for the single backend instance this service runs on. */
@Component
public class AttemptLimiter {

    private static final int MAX_TRACKED_KEYS = 10_000;
    private static final long CLEAN_UP_EVERY = Duration.ofMinutes(1).toMillis();

    private record Window(long startedAt, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;
    private volatile long cleanedUpAt;

    public AttemptLimiter() {
        this(Clock.systemUTC());
    }

    AttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Counts one attempt and rejects it when the key is over its limit for the period. */
    public void check(String key, int limit, Duration period) {
        long now = clock.millis();
        if (windows.size() > MAX_TRACKED_KEYS && now - cleanedUpAt > CLEAN_UP_EVERY) {
            cleanedUpAt = now;
            windows.values().removeIf(w -> now - w.startedAt() > Duration.ofHours(1).toMillis());
        }
        Window window = windows.compute(key, (k, old) ->
                old == null || now - old.startedAt() >= period.toMillis()
                        ? new Window(now, 1)
                        : new Window(old.startedAt(), old.count() + 1));
        if (window.count() > limit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Please try again later.");
        }
    }

    public void reset(String key) {
        windows.remove(key);
    }
}
