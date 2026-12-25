package com.reevibes.ai.security;

/** The signed-in caller, resolved from a session token on the server. Never built from request data. */
public record SessionPrincipal(String userId, String email, boolean admin) {

    public static final String REQUEST_ATTRIBUTE = "reevibes.principal";
}
