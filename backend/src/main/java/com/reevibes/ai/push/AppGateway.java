package com.reevibes.ai.push;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.json.JsonReadFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/** Sends a message to the phone app through Firebase. Does nothing until the store adds its Firebase key. */
@Component
public class AppGateway {

    private static final Logger log = LoggerFactory.getLogger(AppGateway.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final Duration RENEW_BEFORE = Duration.ofMinutes(5);
    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    /** The app creates this channel; Android shows nothing for a channel it does not know. */
    private static final String CHANNEL = "reevibes_updates";

    private final ObjectMapper json;
    private final String projectId;
    private final String account;
    private final PrivateKey key;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
    private String access;
    private Instant accessUntil = Instant.EPOCH;
    /** The last reason a phone was not reached, in words for the owner. Null after a success. */
    private volatile String problem;

    public AppGateway(ObjectMapper json, @Value("${firebase.service.account:}") String saved) {
        this.json = json;
        JsonNode credentials = read(saved);
        PrivateKey readKey = null;
        try {
            readKey = credentials == null ? null : privateKey(credentials.path("private_key").asText());
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            log.error("FIREBASE_SERVICE_ACCOUNT holds no usable key, so phones get no notifications.");
        }
        this.key = readKey;
        if (readKey == null) {
            this.problem = saved == null || saved.isBlank()
                    ? "The setting FIREBASE_SERVICE_ACCOUNT is missing on Render."
                    : "The setting FIREBASE_SERVICE_ACCOUNT on Render is not a working key file from Firebase.";
        }
        this.projectId = credentials == null ? null : credentials.path("project_id").asText();
        this.account = credentials == null ? null : credentials.path("client_email").asText();
    }

    public boolean isReady() {
        return key != null;
    }

    public String problem() {
        return problem;
    }

    /** Asks Google for a pass with the saved key, so a wrong key is noticed before a message is sent. */
    public String check() {
        if (isReady()) {
            try {
                accessToken();
                if (problem != null && problem.startsWith("Google")) {
                    problem = null;
                }
            } catch (IOException | GeneralSecurityException e) {
                problem = e.getMessage();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        return problem;
    }

    CompletableFuture<PushGateway.Result> send(String device, PushMessage message) {
        HttpRequest request;
        try {
            request = HttpRequest.newBuilder(URI.create("https://fcm.googleapis.com/v1/projects/" + projectId + "/messages:send"))
                    .timeout(TIMEOUT).header("Authorization", "Bearer " + accessToken())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(bodyOf(device, message)))).build();
        } catch (IOException | GeneralSecurityException e) {
            problem = e.getMessage();
            log.warn("Firebase could not be used: {}", e.getMessage());
            return CompletableFuture.completedFuture(PushGateway.Result.FAILED);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return CompletableFuture.completedFuture(PushGateway.Result.FAILED);
        }
        return http.sendAsync(request, HttpResponse.BodyHandlers.ofString()).thenApply(this::resultOf)
                .exceptionally(error -> {
                    log.warn("Firebase could not be reached: {}", error.getMessage());
                    return PushGateway.Result.FAILED;
                });
    }

    static Map<String, Object> bodyOf(String device, PushMessage message) {
        Map<String, Object> shown = new LinkedHashMap<>();
        shown.put("title", message.title());
        shown.put("body", message.body() == null ? "" : message.body());
        if (message.image() != null && message.image().startsWith("https://")) {
            shown.put("image", message.image());
        }
        return Map.of("message", Map.of("token", device, "notification", shown,
                "data", Map.of("id", message.id(), "link", message.link() == null ? "/" : message.link()),
                "android", Map.of("priority", "HIGH", "notification", Map.of("channel_id", CHANNEL))));
    }

    private PushGateway.Result resultOf(HttpResponse<String> response) {
        if (response.statusCode() == 200) {
            problem = null;
            return PushGateway.Result.SENT;
        }
        if (response.statusCode() == 404 || response.body().contains("UNREGISTERED")) {
            return PushGateway.Result.GONE;
        }
        problem = response.body().contains("SENDER_ID_MISMATCH")
                ? "The Firebase key on Render belongs to another Firebase project than the app."
                : "Firebase answered with status " + response.statusCode() + ".";
        log.warn("{} {}", problem, response.body().replaceAll("\\s+", " "));
        return PushGateway.Result.FAILED;
    }

    private synchronized String accessToken() throws IOException, InterruptedException, GeneralSecurityException {
        if (access != null && Instant.now().isBefore(accessUntil)) {
            return access;
        }
        long now = Instant.now().getEpochSecond();
        String content = part(json.writeValueAsBytes(Map.of("alg", "RS256", "typ", "JWT"))) + "."
                + part(json.writeValueAsBytes(Map.of("iss", account, "scope", SCOPE, "aud", TOKEN_URL, "iat", now, "exp", now + 3600)));
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(content.getBytes(StandardCharsets.US_ASCII));
        String form = "grant_type=" + URLEncoder.encode("urn:ietf:params:oauth:grant-type:jwt-bearer", StandardCharsets.UTF_8)
                + "&assertion=" + content + "." + part(signer.sign());
        HttpResponse<String> answer = http.send(HttpRequest.newBuilder(URI.create(TOKEN_URL)).timeout(TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
        JsonNode reply = json.readTree(answer.body());
        if (answer.statusCode() != 200 || !reply.hasNonNull("access_token")) {
            throw new IOException("Google refused the Firebase key with status " + answer.statusCode());
        }
        access = reply.get("access_token").asText();
        accessUntil = Instant.now().plusSeconds(reply.path("expires_in").asLong(3600)).minus(RENEW_BEFORE);
        return access;
    }

    /**
     * The key file as it is, or packed as base64 for hosts that dislike line breaks. Quotes around the whole text and
     * line breaks inside the key are left over from copying and do no harm.
     */
    private JsonNode read(String saved) {
        if (saved == null || saved.isBlank()) {
            return null;
        }
        try {
            String pasted = saved.replace("\uFEFF", "").trim().replaceAll("^['\"`]+(?=\\{)|(?<=\\})['\"`]+$", "");
            String text = pasted.startsWith("{") ? pasted
                    : new String(Base64.getMimeDecoder().decode(pasted), StandardCharsets.UTF_8);
            return json.reader().with(JsonReadFeature.ALLOW_UNESCAPED_CONTROL_CHARS).readTree(text);
        } catch (JsonProcessingException | IllegalArgumentException e) {
            log.error("FIREBASE_SERVICE_ACCOUNT is not the key file from Firebase, so phones get no notifications.");
            return null;
        }
    }

    private static PrivateKey privateKey(String pem) throws GeneralSecurityException {
        String body = pem.replaceAll("-----[A-Z ]+-----", "").replaceAll("\\\\n|\\s", "");
        return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(body)));
    }

    private static String part(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
