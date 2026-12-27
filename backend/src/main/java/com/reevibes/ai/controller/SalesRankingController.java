package com.reevibes.ai.controller;

import com.reevibes.ai.service.SalesRankingService;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class SalesRankingController {

    private final SalesRankingService ranking;

    public SalesRankingController(SalesRankingService ranking) {
        this.ranking = ranking;
    }

    @GetMapping("/api/products/best-sellers")
    public List<String> bestSellers() {
        return ranking.bestSellers();
    }
}
