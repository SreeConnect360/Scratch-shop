package com.reevibes.ai.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;

/** Hands an encrypted message to the browser maker's push service. */
@Component
public class PushGateway {

    public enum Result { SENT, GONE, FAILED }

    private static final Logger log = LoggerFactory.getLogger(PushGateway.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final Duration TOKEN_LIFE = Duration.ofHours(12);
    private static final String KEEP_FOR_SECONDS = "86400";

    private final PushKeys keys;
    private final String contact;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT)
            .followRedirects(HttpClient.Redirect.NEVER).build();

    public PushGateway(PushKeys keys, @Value("${app.push.contact:https://reevibes.com}") String contact) {
        this.keys = keys;
        this.contact = contact;
    }

    public CompletableFuture<Result> send(PushSubscription to, byte[] message) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(to.endpoint())).timeout(TIMEOUT)
                    .header("Authorization", "vapid t=" + token(to.endpoint()) + ", k=" + keys.publicKey())
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("TTL", KEEP_FOR_SECONDS)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(
                            WebPushCrypto.encrypt(message, to.p256dh(), to.auth())))
                    .build();
            return http.sendAsync(request, HttpResponse.BodyHandlers.discarding())
                    .thenApply(response -> resultOf(response.statusCode()))
                    .exceptionally(error -> {
                        log.warn("A push service could not be reached: {}", error.getMessage());
                        return Result.FAILED;
                    });
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            log.warn("A browser's push address is unusable and is forgotten: {}", e.getMessage());
            return CompletableFuture.completedFuture(Result.GONE);
        }
    }

    private String token(String endpoint) throws GeneralSecurityException {
        URI address = URI.create(endpoint);
        String claims = "{\"aud\":\"https://" + address.getAuthority() + "\",\"exp\":"
                + Instant.now().plus(TOKEN_LIFE).getEpochSecond() + ",\"sub\":\"" + contact + "\"}";
        return WebPushCrypto.signedToken(claims, keys.privateKey());
    }

    private static Result resultOf(int status) {
        if (status == 404 || status == 410) {
            return Result.GONE;
        }
        if (status < 200 || status > 299) {
            log.warn("A push service answered {}", status);
            return Result.FAILED;
        }
        return Result.SENT;
    }
}
