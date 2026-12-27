package com.reevibes.ai.security;

import com.reevibes.ai.repository.ReturnRequestRepository;
import com.reevibes.ai.repository.ShopOrderRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

import java.util.Map;

/** Enforces {@link AccessPolicy} and record ownership before any controller method runs. */
@Component
public class ApiAuthInterceptor implements HandlerInterceptor {

    private static final String BEARER = "Bearer ";

    private final AuthTokenService tokens;
    private final ShopOrderRepository orders;
    private final ReturnRequestRepository returns;

    public ApiAuthInterceptor(AuthTokenService tokens, ShopOrderRepository orders,
                              ReturnRequestRepository returns) {
        this.tokens = tokens;
        this.orders = orders;
        this.returns = returns;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod) || CorsUtils.isPreFlightRequest(request)) {
            return true;
        }
        String pattern = String.valueOf(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
        if ("/error".equals(pattern) || "${server.error.path:${error.path:/error}}".equals(pattern)) {
            return true;
        }
        AccessPolicy.Access access = AccessPolicy.of(request.getMethod(), pattern);
        SessionPrincipal principal = tokens.resolveSession(bearerToken(request)).orElse(null);
        request.setAttribute(SessionPrincipal.REQUEST_ATTRIBUTE, principal);

        if (access == AccessPolicy.Access.PUBLIC) {
            return true;
        }
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
        }
        if (principal.admin()) {
            return true;
        }
        if (access == AccessPolicy.Access.ADMIN) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not have access to this.");
        }
        requireOwnership(request, pattern, principal);
        return true;
    }

    @SuppressWarnings("unchecked")
    private void requireOwnership(HttpServletRequest request, String pattern, SessionPrincipal principal) {
        Map<String, String> variables =
                (Map<String, String>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        String id = variables == null ? null : variables.get("id");
        if (id == null) {
            return;
        }
        boolean owned = pattern.startsWith("/api/orders/")
                ? orders.findById(id).map(o -> principal.userId().equals(o.getUserId())).orElse(false)
                : pattern.startsWith("/api/returns/")
                ? returns.findById(id).map(r -> principal.userId().equals(r.getCustomerId())).orElse(false)
                : id.equals(principal.userId());
        if (!owned) {
            // Same answer for "missing" and "someone else's", so ids cannot be probed.
            throw new ApiException(HttpStatus.NOT_FOUND, "Not found.");
        }
    }

    public static String bearerToken(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        return header != null && header.startsWith(BEARER) ? header.substring(BEARER.length()).trim() : null;
    }
}
