package com.reevibes.ai.security;

import java.util.Set;

/**
 * Decides who may call an endpoint, from its HTTP method and the route pattern Spring matched.
 * Anything not listed here is admin only, so a new endpoint is private until someone opens it.
 */
public final class AccessPolicy {

    public enum Access { PUBLIC, CUSTOMER, ADMIN }

    private static final Set<String> PUBLIC = Set.of(
            "GET /", "GET /health", "GET /api/sync/version",
            "GET /api/buckets",
            "GET /api/homepage-layout", "GET /api/homepage-layout/live", "GET /api/homepage-layout/published",
            "GET /api/coupons", "POST /api/coupons/validate",
            "GET /api/reviews", "GET /api/reviews/product/{productId}", "GET /api/photos/{photoId}",
            "GET /api/delivery-estimate",
            "GET /api/vendors/products", "GET /api/products", "GET /api/admin/products",
            "GET /api/products/best-sellers", "GET /api/products/{id}/share.jpg", "GET /api/push/key",
            "POST /api/ai/chat",
            "POST /api/auth/send-otp", "POST /api/auth/verify-otp", "POST /api/auth/signup",
            "POST /api/auth/signin", "POST /api/auth/admin/signin", "POST /api/auth/google",
            "POST /api/auth/supabase", "POST /api/auth/forgot-password", "POST /api/auth/reset-password",
            "POST /api/auth/logout");

    private static final Set<String> CUSTOMER = Set.of(
            "GET /api/auth/me",
            "GET /api/customers", "POST /api/customers", "PUT /api/customers/{id}", "DELETE /api/customers/{id}",
            "PUT /api/customers/change-email",
            "GET /api/orders", "POST /api/orders", "POST /api/orders/{id}/cancel",
            "POST /api/orders/{id}/refresh", "POST /api/returns/{id}/refresh",
            "GET /api/orders/{id}/invoice", "GET /api/orders/{id}/print-invoice", "GET /api/orders/{id}/invoice.pdf",
            "POST /api/create-order", "POST /api/razorpay/orders", "POST /api/v1/orders",
            "POST /api/verify-payment",
            "GET /api/returns", "POST /api/returns",
            "GET /api/reviews/mine", "POST /api/reviews", "POST /api/wallet/redeem",
            "POST /api/wallet/topup", "POST /api/wallet/topup/confirm",
            "POST /api/push/subscriptions", "POST /api/push/devices", "POST /api/push/devices/forget");

    /** Webhook receivers check the sender's signature or token themselves. */
    private static final Set<String> WEBHOOK_SUFFIXES = Set.of(
            "/webhooks/razorpay", "/razorpay/webhook",
            "/fulfillment-updates", "/shiprocket/webhook", "/webhooks/shipping",
            "/delivery-events/callback", "/package-tracking/callback");

    private AccessPolicy() {
    }

    public static Access of(String method, String pattern) {
        String verb = "HEAD".equals(method) ? "GET" : method;
        String key = verb + " " + pattern;
        if (PUBLIC.contains(key) || isWebhook(verb, pattern)) {
            return Access.PUBLIC;
        }
        return CUSTOMER.contains(key) ? Access.CUSTOMER : Access.ADMIN;
    }

    private static boolean isWebhook(String verb, String pattern) {
        return ("GET".equals(verb) || "POST".equals(verb))
                && WEBHOOK_SUFFIXES.stream().anyMatch(pattern::endsWith);
    }
}
