package com.reevibes.ai.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

class AppGatewayTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    /** Made for this test and thrown away afterwards. */
    private static String keyFile;

    /** Stands in for Google: hands out a pass and answers every message with the status and text set here. */
    private HttpServer google;
    private final List<String> asked = new CopyOnWriteArrayList<>();
    private volatile int status = 200;
    private volatile String answer = "{}";

    @BeforeEach
    void startGoogle() throws IOException {
        google = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        google.createContext("/", exchange -> {
            boolean pass = exchange.getRequestURI().getPath().equals("/token");
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            if (!pass) {
                asked.add(exchange.getRequestURI().getPath() + " " + body);
            }
            byte[] reply = (pass ? "{\"access_token\":\"pass\",\"expires_in\":3600}" : answer).getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(pass ? 200 : status, reply.length);
            exchange.getResponseBody().write(reply);
            exchange.close();
        });
        google.start();
    }

    @AfterEach
    void stopGoogle() {
        google.stop(0);
    }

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

    private AppGateway with(String saved) {
        String address = "http://127.0.0.1:" + google.getAddress().getPort();
        return new AppGateway(JSON, saved, "app-project", address + "/token", address + "/v1/projects/");
    }

    private static PushMessage message() {
        return new PushMessage("m1", "order", "Your order is on its way", "It arrives tomorrow", "/orders", null, null, "u1");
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

    @Test
    @DisplayName("messages go to the project of the app, also with a key from another project")
    void send_keyOfAnotherProject_goesToTheAppsProject() {
        AppGateway gateway = with(keyFile);

        assertThat(gateway.send("phone", message()).join()).isEqualTo(PushGateway.Result.SENT);

        assertThat(asked).singleElement().asString().startsWith("/v1/projects/app-project/messages:send ").contains("\"phone\"");
    }

    @Test
    @DisplayName("the check asks Google without sending anything to a phone")
    void check_workingKey_onlyValidates() {
        AppGateway gateway = with(keyFile);

        assertThat(gateway.check()).isNull();

        assertThat(asked).singleElement().asString().contains("\"validate_only\":true").doesNotContain("\"token\"");
    }

    @Test
    @DisplayName("a key without permission is explained, and the box disappears once the role is given")
    void check_missingRole_isExplainedUntilGiven() {
        AppGateway gateway = with(keyFile);
        status = 403;
        answer = "{\"error\":{\"code\":403,\"status\":\"PERMISSION_DENIED\"}}";

        assertThat(gateway.check()).contains("sender@shop.example").contains("app-project")
                .contains("Firebase Cloud Messaging API Admin");

        status = 200;
        answer = "{}";
        assertThat(gateway.check()).isNull();
    }

    @Test
    @DisplayName("a messaging service that is switched off is explained")
    void check_serviceSwitchedOff_isExplained() {
        AppGateway gateway = with(keyFile);
        status = 403;
        answer = "{\"error\":{\"status\":\"PERMISSION_DENIED\",\"details\":[{\"reason\":\"SERVICE_DISABLED\"}]}}";

        assertThat(gateway.check()).contains("switched off").contains("shop");
    }

    @Test
    @DisplayName("only a phone Firebase no longer knows is forgotten, not every phone after a wrong project name")
    void send_notFound_forgetsOnlyUnregisteredPhones() {
        AppGateway gateway = with(keyFile);
        status = 404;
        answer = "{\"error\":{\"status\":\"NOT_FOUND\"}}";
        assertThat(gateway.send("phone", message()).join()).isEqualTo(PushGateway.Result.FAILED);

        answer = "{\"error\":{\"status\":\"NOT_FOUND\",\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}}";
        assertThat(gateway.send("phone", message()).join()).isEqualTo(PushGateway.Result.GONE);
    }
}
