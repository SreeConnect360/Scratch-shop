package com.reevibes.ai.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** The order of the checks every request passes before a controller sees it, and what they share. */
final class SecurityFilters {

    static final int HEADERS = Ordered.HIGHEST_PRECEDENCE + 10;
    static final int CORS = Ordered.HIGHEST_PRECEDENCE + 20;
    static final int RATE_LIMIT = Ordered.HIGHEST_PRECEDENCE + 30;
    static final int BODY_SIZE = Ordered.HIGHEST_PRECEDENCE + 40;

    private SecurityFilters() {
    }

    /** The path as routes are matched: decoded, without ";extras" or doubled slashes, so a limit can't be dodged. */
    static String pathOf(HttpServletRequest request) {
        String path = request.getServletPath() + (request.getPathInfo() == null ? "" : request.getPathInfo());
        return path.replaceAll("/{2,}", "/");
    }

    /** Messages are fixed texts from this package, so they need no escaping. */
    static void refuse(HttpServletResponse response, HttpStatus status, String message) throws IOException {
        response.setStatus(status.value());
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"message\":\"" + message + "\",\"error\":\"" + message + "\"}");
    }
}
