package com.reevibes.ai.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Set;

/** Notes every change an admin makes through the API. */
@Component
public class AdminAuditInterceptor implements HandlerInterceptor {

    private static final Set<String> READING = Set.of("GET", "HEAD", "OPTIONS");
    private static final int SERVER_ERROR = 500;

    private final AdminAuditLog auditLog;

    public AdminAuditInterceptor(AdminAuditLog auditLog) {
        this.auditLog = auditLog;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception failure) {
        if (READING.contains(request.getMethod())
                || !(request.getAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) instanceof SessionPrincipal principal)
                || !principal.admin()) {
            return;
        }
        auditLog.note(principal.email(), request.getMethod(), request.getRequestURI(),
                failure == null ? response.getStatus() : SERVER_ERROR, ClientAddress.of(request));
    }
}
