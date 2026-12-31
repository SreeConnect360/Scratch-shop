package com.reevibes.ai.controller;

import com.reevibes.ai.push.AppDevices;
import com.reevibes.ai.push.AppGateway;
import com.reevibes.ai.push.PushKeys;
import com.reevibes.ai.push.PushSender;
import com.reevibes.ai.push.PushSubscription;
import com.reevibes.ai.push.PushSubscriptionStore;
import com.reevibes.ai.security.SessionPrincipal;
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
public class PushController {

    private final PushKeys keys;
    private final PushSubscriptionStore subscriptions;
    private final PushSender sender;
    private final AppDevices devices;
    private final AppGateway app;

    public PushController(PushKeys keys, PushSubscriptionStore subscriptions, PushSender sender,
                          AppDevices devices, AppGateway app) {
        this.keys = keys;
        this.subscriptions = subscriptions;
        this.sender = sender;
        this.devices = devices;
        this.app = app;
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

    @PostMapping("/devices")
    public Map<String, Boolean> addPhone(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal customer,
                                         @RequestBody Map<String, String> body) {
        devices.save(customer.userId(), body.get("token"));
        return Map.of("subscribed", true);
    }

    /** Called when someone signs out of the app. */
    @PostMapping("/devices/forget")
    public Map<String, Boolean> removePhone(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal customer,
                                            @RequestBody Map<String, String> body) {
        devices.forget(customer.userId(), body.get("token"));
        return Map.of("subscribed", false);
    }

    /** How many customers a message can reach outside the shop, and what stops it from reaching phones. */
    public record Audience(int customers, int phones, String phoneProblem) {
    }

    /** Admin only. */
    @GetMapping("/audience")
    public Audience audience() {
        return new Audience(subscriptions.countCustomers(), devices.countCustomers(), app.check());
    }

    /** Admin only: sends what is waiting now instead of on the next round. */
    @PostMapping("/send")
    public Map<String, Boolean> send() {
        sender.sendDue();
        return Map.of("sent", true);
    }
}
