package com.reevibes.ai.controller;

import com.reevibes.ai.push.PushKeys;
import com.reevibes.ai.push.PushSender;
import com.reevibes.ai.push.PushSubscription;
import com.reevibes.ai.push.PushSubscriptionStore;
import com.reevibes.ai.security.SessionPrincipal;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Browser notifications: who wants them, and sending what is waiting. */
@RestController
@RequestMapping("/api/push")
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class PushController {

    private final PushKeys keys;
    private final PushSubscriptionStore subscriptions;
    private final PushSender sender;

    public PushController(PushKeys keys, PushSubscriptionStore subscriptions, PushSender sender) {
        this.keys = keys;
        this.subscriptions = subscriptions;
        this.sender = sender;
    }

    @GetMapping("/key")
    public Map<String, String> key() {
        return Map.of("publicKey", keys.publicKey());
    }

    @PostMapping("/subscriptions")
    public Map<String, Boolean> subscribe(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal customer,
                                          @RequestBody PushSubscription subscription) {
        subscriptions.save(customer.userId(), subscription);
        return Map.of("subscribed", true);
    }

    /** Admin only: how many customers a message can reach in their browser. */
    @GetMapping("/audience")
    public Map<String, Integer> audience() {
        return Map.of("customers", subscriptions.countCustomers());
    }

    /** Admin only: sends what is waiting now instead of on the next round. */
    @PostMapping("/send")
    public Map<String, Boolean> send() {
        sender.sendDue();
        return Map.of("sent", true);
    }
}
