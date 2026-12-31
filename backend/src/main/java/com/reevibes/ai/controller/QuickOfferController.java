package com.reevibes.ai.controller;

import com.reevibes.ai.service.QuickOffers;
import com.reevibes.ai.service.SyncService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

/** Admin only, like every route AccessPolicy does not name. */
@RestController
@RequestMapping("/api/products/{id}/offer")
public class QuickOfferController {

    public record Wanted(BigDecimal price, int customers) {
    }

    private final QuickOffers offers;
    private final SyncService sync;

    public QuickOfferController(QuickOffers offers, SyncService sync) {
        this.offers = offers;
        this.sync = sync;
    }

    @PutMapping
    public QuickOffers.Offer start(@PathVariable String id, @RequestBody Wanted wanted) {
        QuickOffers.Offer offer = offers.start(id, wanted.price(), wanted.customers());
        sync.bumpVersion();
        return offer;
    }

    @DeleteMapping
    public QuickOffers.Offer end(@PathVariable String id) {
        QuickOffers.Offer offer = offers.end(id);
        sync.bumpVersion();
        return offer;
    }
}
