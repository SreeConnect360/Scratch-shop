package com.reevibes.ai.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;
import java.util.Map;

/** Cloudflare Turnstile, for the public forms that send an email. Off until TURNSTILE_SECRET is set. */
@Component
public class CaptchaCheck {

    private static final Logger log = LoggerFactory.getLogger(CaptchaCheck.class);
    private static final String VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    private static final Duration PATIENCE = Duration.ofSeconds(5);

    private final String secret;
    private final RestTemplate http;

    public CaptchaCheck(@Value("${app.captcha.secret}") String secret) {
        this.secret = secret == null ? "" : secret.trim();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(PATIENCE);
        factory.setReadTimeout(PATIENCE);
        this.http = new RestTemplate(factory);
    }

    public void require(String token) {
        if (secret.isEmpty()) {
            return;
        }
        if (token == null || token.isBlank() || !isGenuine(token)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "We could not confirm that you are a person. Please reload the page and try again.");
        }
    }

    /** When Cloudflare itself is down people can still sign up; the attempt limits keep counting. */
    private boolean isGenuine(String token) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("secret", secret);
        form.add("response", token);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        try {
            Map<?, ?> answer = http.postForObject(VERIFY, new HttpEntity<>(form, headers), Map.class);
            return answer != null && Boolean.TRUE.equals(answer.get("success"));
        } catch (RestClientException e) {
            log.warn("The captcha service did not answer: {}", e.getClass().getSimpleName());
            return true;
        }
    }
}
