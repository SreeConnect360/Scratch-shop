package com.reevibes.ai.security;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;

import java.util.List;

/**
 * Stops startup with a clear list when a secret is missing. Render keeps the previous version live
 * when a new one fails to start, so a missing value cannot silently break payments or webhooks.
 */
public class RequiredSettings implements EnvironmentPostProcessor {

    static final List<String> REQUIRED = List.of(
            "DB_PASSWORD",
            "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET",
            "SHIPROCKET_EMAIL", "SHIPROCKET_PASSWORD", "SHIPROCKET_WEBHOOK_TOKEN");

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        if (environment.matchesProfiles("test")) {
            return;
        }
        List<String> missing = missing(environment);
        if (!missing.isEmpty()) {
            throw new IllegalStateException(
                    "Missing required environment variables: " + String.join(", ", missing));
        }
    }

    static List<String> missing(ConfigurableEnvironment environment) {
        return REQUIRED.stream()
                .filter(name -> environment.getProperty(name, "").isBlank())
                .toList();
    }
}
