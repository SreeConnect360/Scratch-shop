package com.reevibes.ai.push;

/** One browser that allowed notifications. */
public record PushSubscription(String endpoint, String p256dh, String auth) {
}
