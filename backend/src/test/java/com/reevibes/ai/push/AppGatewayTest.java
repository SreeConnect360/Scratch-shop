package com.reevibes.ai.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AppGatewayTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    /** Made for this test and thrown away afterwards. */
    private static String keyFile;

    @BeforeAll
    static void makeKeyFile() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        String body = Base64.getMimeEncoder(64, new byte[] {'\n'})
                .encodeToString(generator.generateKeyPair().getPrivate().getEncoded());
        keyFile = JSON.writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("project_id", "shop",
                "client_email", "sender@shop.example", "private_key", header("BEGIN") + "\n" + body + "\n" + header("END") + "\n"));
    }

    private static String header(String word) {
        return "-----" + word + " PRIVATE KEY-----";
    }

    private static AppGateway with(String saved) {
        return new AppGateway(JSON, saved);
    }

    @Test
    @DisplayName("the key file is accepted in every form it gets pasted in")
    void read_pastedForms_areAccepted() {
        assertThat(with(keyFile).isReady()).isTrue();
        assertThat(with("  '" + keyFile + "' \n").isReady()).isTrue();
        assertThat(with("\"" + keyFile + "\"").isReady()).isTrue();
        assertThat(with("\uFEFF" + keyFile).isReady()).isTrue();
        assertThat(with(keyFile.replace("\\n", "\n")).isReady()).isTrue();
        assertThat(with(Base64.getEncoder().encodeToString(keyFile.getBytes(StandardCharsets.UTF_8))).isReady()).isTrue();
    }

    @Test
    @DisplayName("a missing or wrong key is explained to the owner")
    void problem_unusableKey_isExplained() {
        assertThat(with("").problem()).contains("missing on Render");
        assertThat(with("AIzaNotAKeyFile").problem()).contains("not a working key file");
        assertThat(with("{\"project_info\":{}}").problem()).contains("not a working key file");
        assertThat(with("").isReady()).isFalse();
    }
}
