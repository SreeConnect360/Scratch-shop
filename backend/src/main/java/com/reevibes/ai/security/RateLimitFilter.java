package com.reevibes.ai.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.List;

/**
 * Limits how often one network address may call the API. Phone networks put many people behind one
 * address, so these limits are generous; the sign-in and code checks also count per email address.
 */
@Component
@Order(SecurityFilters.RATE_LIMIT)
public class RateLimitFilter extends OncePerRequestFilter {

    private record Limit(String name, List<String> paths, int calls, Duration period) {
        boolean covers(String path) {
            return paths.stream().anyMatch(path::equals);
        }
    }

    private static final Limit EVERYTHING = new Limit("all", List.of(), 600, Duration.ofMinutes(1));
    private static final List<Limit> SENSITIVE = List.of(
            new Limit("admin", List.of("/api/auth/admin/signin"), 20, Duration.ofMinutes(15)),
            new Limit("codes", List.of("/api/auth/send-otp", "/api/auth/forgot-password"), 30, Duration.ofHours(1)),
            new Limit("auth", List.of("/api/auth/signin", "/api/auth/verify-otp", "/api/auth/signup",
                    "/api/auth/reset-password", "/api/auth/google", "/api/auth/supabase"), 100, Duration.ofMinutes(15)),
            new Limit("ai", List.of("/api/ai/chat"), 40, Duration.ofMinutes(5)),
            new Limit("guess", List.of("/api/coupons/validate", "/api/wallet/redeem"), 40, Duration.ofMinutes(10)),
            new Limit("courier", List.of("/api/delivery-estimate"), 60, Duration.ofMinutes(5)));

    private final AttemptLimiter limiter;

    public RateLimitFilter(AttemptLimiter limiter) {
        this.limiter = limiter;
    }

    /** The scheduled job that keeps the server awake asks for /health; browsers ask OPTIONS before a call. */
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return "/health".equals(request.getRequestURI()) || "OPTIONS".equals(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String caller = ClientAddress.of(request);
        String path = SecurityFilters.pathOf(request);
        try {
            count(EVERYTHING, caller);
            for (Limit limit : SENSITIVE) {
                if (limit.covers(path)) {
                    count(limit, caller);
                }
            }
        } catch (ApiException e) {
            SecurityFilters.refuse(response, HttpStatus.TOO_MANY_REQUESTS, e.getMessage());
            return;
        }
        chain.doFilter(request, response);
    }

    private void count(Limit limit, String caller) {
        limiter.check("ip-" + limit.name() + ":" + caller, limit.calls(), limit.period());
    }
}
