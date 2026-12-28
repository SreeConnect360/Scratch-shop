package com.reevibes.ai.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/** Browser protections for every answer, including refusals. */
@Component
@Order(SecurityFilters.HEADERS)
public class SecurityHeadersFilter extends OncePerRequestFilter {

    private static final String PHOTOS = "/api/photos/";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("Strict-Transport-Security", "max-age=31536000");
        // Photos choose their own caching. Every other answer to a signed-in person stays out of caches.
        boolean isPersonal = request.getHeader("Authorization") != null
                || request.getRequestURI().startsWith("/api/auth/");
        if (isPersonal && !request.getRequestURI().startsWith(PHOTOS)) {
            response.setHeader("Cache-Control", "no-store");
        }
        chain.doFilter(request, response);
    }
}
