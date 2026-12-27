package com.reevibes.ai.push;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.PrivateKey;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.util.Map;

/**
 * The store's identity towards browsers. Made once and kept in a table only the backend can read:
 * a new pair would silently cut off everyone who already allowed notifications.
 */
@Component
public class PushKeys {

    private final JdbcTemplate jdbc;
    private volatile Pair pair;

    public PushKeys(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String publicKey() {
        return load().publicKey();
    }

    PrivateKey privateKey() {
        return load().privateKey();
    }

    private Pair load() {
        Pair known = pair;
        if (known == null) {
            known = read();
            pair = known;
        }
        return known;
    }

    private Pair read() {
        try {
            if (jdbc.queryForList("SELECT 1 FROM private.push_keys").isEmpty()) {
                KeyPair made = WebPushCrypto.newKeyPair();
                jdbc.update("INSERT INTO private.push_keys (public_key, private_key) VALUES (?, ?) ON CONFLICT DO NOTHING",
                        WebPushCrypto.encode(WebPushCrypto.point((ECPublicKey) made.getPublic())),
                        WebPushCrypto.encode(WebPushCrypto.secretValue((ECPrivateKey) made.getPrivate())));
            }
            Map<String, Object> row = jdbc.queryForMap("SELECT public_key, private_key FROM private.push_keys");
            return new Pair((String) row.get("public_key"),
                    WebPushCrypto.privateKey(WebPushCrypto.decode((String) row.get("private_key"))));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("The push keys could not be prepared", e);
        }
    }

    private record Pair(String publicKey, PrivateKey privateKey) {
    }
}
