package com.reevibes.ai.push;

/** A row of shop_notifications that still has to reach browsers. No user means everyone. */
record PushMessage(String id, String kind, String title, String body, String link, String image,
                   String itemId, String userId) {
}
