package com.reevibes.ai.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Constant-time checks. An unset secret or a missing value never matches. */
public final class Signatures {

    private static final String ALGORITHM = "HmacSHA256";

    private Signatures() {
    }

    public static boolean hmacMatches(String secret, String data, String signature) {
        if (isBlank(secret) || data == null || isBlank(signature)) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM));
            String expected = HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
            return constantTimeEquals(expected, signature.trim().toLowerCase());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 is unavailable", e);
        }
    }

    public static boolean secretMatches(String expected, String provided) {
        return !isBlank(expected) && !isBlank(provided) && constantTimeEquals(expected.trim(), provided.trim());
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
