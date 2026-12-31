package com.acme.cockpit.modules;

import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.BrowserCookies;
import com.acme.cockpit.CockpitApplication;
import com.sun.net.httpserver.HttpServer;
import io.vanillabp.cockpit.bpms.api.v1_1.RegisterWorkflowModuleEvent;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Pattern;
import java.util.zip.GZIPOutputStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;
import tools.jackson.databind.json.JsonMapper;

/**
 * Proves EXT-059, EXT-061 and BE-042 (a page of a module in a frame) against the whole application. A small HTTP server plays a workflow
 * module which serves a manifest with caching headers and a compressed body. The test reaches it
 * through the proxy of the cockpit below /wm/<id>/, with and without the login.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(classes = CockpitApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class WorkflowModulesProxyTest {

    private static final String ENTITY_TAG = "\"build-1\"";

    private static final String LAST_MODIFIED = "Wed, 21 Oct 2026 07:28:00 GMT";

    private static final String MANIFEST = "{\"manifestVersion\":1,\"entries\":{}}";

    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    private static final GenericContainer<?> KEYCLOAK = new GenericContainer<>("quay.io/keycloak/keycloak:26.8.2")
        .withCopyFileToContainer(
            MountableFile.forHostPath(Path.of("keycloak", "realm.json").toAbsolutePath()),
            "/opt/keycloak/data/import/realm.json")
        .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "admin")
        .withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", "admin")
        .withCommand("start-dev", "--import-realm")
        .withExposedPorts(8080)
        .waitingFor(Wait.forHttp("/realms/business-cockpit").forPort(8080).withStartupTimeout(Duration.ofMinutes(3)));

    private static final Pattern ACTION_OF_THE_LOGIN_FORM = Pattern.compile("<form[^>]*action=\"([^\"]*)\"");

    private static final JsonMapper JSON = JsonMapper.builder().findAndAddModules().build();

    // The paths that reached the workflow module.
    private static final List<String> REACHED_THE_MODULE = new CopyOnWriteArrayList<>();

    private static HttpServer workflowModule;

    @BeforeAll
    static void startTheServices() throws IOException {
        workflowModule = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        workflowModule.createContext("/", exchange -> {
            REACHED_THE_MODULE.add(exchange.getRequestURI().getPath());
            exchange.getResponseHeaders().add("ETag", ENTITY_TAG);
            exchange.getResponseHeaders().add("Last-Modified", LAST_MODIFIED);
            exchange.getResponseHeaders().add("Cache-Control", "no-cache");
            exchange.getResponseHeaders().add("X-Frame-Options", "SAMEORIGIN");
            final var unchanged = ENTITY_TAG.equals(exchange.getRequestHeaders().getFirst("If-None-Match"))
                || LAST_MODIFIED.equals(exchange.getRequestHeaders().getFirst("If-Modified-Since"));
            if (unchanged) {
                exchange.sendResponseHeaders(304, -1);
            } else {
                final var body = gzip(MANIFEST);
                exchange.getResponseHeaders().add("Content-Encoding", "gzip");
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
            exchange.close();
        });
        workflowModule.start();
        MONGODB.start();
        KEYCLOAK.start();
    }

    @AfterAll
    static void stopTheModule() {
        workflowModule.stop(0);
    }

    @DynamicPropertySource
    static void tellTheApplicationWhereTheServicesAre(final DynamicPropertyRegistry properties) {
        properties.add("spring.mongodb.uri", MONGODB::getReplicaSetUrl);
        properties.add("spring.security.oauth2.client.provider.keycloak.issuer-uri",
            () -> keycloakUri() + "/realms/business-cockpit");
        properties.add("business-cockpit.user-directory.keycloak.server-url", WorkflowModulesProxyTest::keycloakUri);
    }

    private static String keycloakUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
    }

    private static byte[] gzip(final String text) throws IOException {
        final var bytes = new ByteArrayOutputStream();
        try (var compressed = new GZIPOutputStream(bytes)) {
            compressed.write(text.getBytes());
        }
        return bytes.toByteArray();
    }

    @LocalServerPort
    private int port;

    @Test
    void aRequestWithoutTheLoginGets401AndDoesNotReachTheModule() throws Exception {
        registerTheModule();
        REACHED_THE_MODULE.clear();

        final var answer = new Browser().get("/wm/proxied/bc-manifest.json");

        assertThat(answer.statusCode()).isEqualTo(401);
        assertThat(REACHED_THE_MODULE).isEmpty();
    }

    @Test
    void withTheLoginTheRequestReachesTheModuleAndTheCachingHeadersComeBackUnchanged() throws Exception {
        registerTheModule();
        final var clerk = new Browser().loginAs("clerk");

        final var answer = clerk.get("/wm/proxied/bc-manifest.json");

        assertThat(answer.statusCode()).isEqualTo(200);
        assertThat(REACHED_THE_MODULE).contains("/mod/bc-manifest.json");
        assertThat(answer.headers().firstValue("ETag")).hasValue(ENTITY_TAG);
        assertThat(answer.headers().firstValue("Last-Modified")).hasValue(LAST_MODIFIED);
        assertThat(answer.headers().firstValue("Cache-Control")).hasValue("no-cache");
        assertThat(answer.headers().firstValue("Content-Encoding")).hasValue("gzip");
        assertThat(answer.body()).isEqualTo(gzip(MANIFEST));
    }

    /** Spring Security puts its own value in the place of the one of the module, which is DENY by default. */
    @Test
    void aPageOfAModuleMayBeShownInAFrameOfTheCockpit() throws Exception {
        registerTheModule();
        final var clerk = new Browser().loginAs("clerk");

        final var answer = clerk.get("/wm/proxied/viewer.html");

        assertThat(answer.statusCode()).isEqualTo(200);
        assertThat(answer.headers().allValues("X-Frame-Options")).containsExactly("SAMEORIGIN");
    }

    @Test
    void aManifestThatDidNotChangeComesBackAs304ForBothConditions() throws Exception {
        registerTheModule();
        final var clerk = new Browser().loginAs("clerk");

        assertThat(clerk.get("/wm/proxied/bc-manifest.json", "If-None-Match", ENTITY_TAG).statusCode())
            .isEqualTo(304);
        assertThat(clerk.get("/wm/proxied/bc-manifest.json", "If-Modified-Since", LAST_MODIFIED).statusCode())
            .isEqualTo(304);
    }

    private void registerTheModule() throws Exception {
        final var module = new RegisterWorkflowModuleEvent();
        module.setUri("http://127.0.0.1:" + workflowModule.getAddress().getPort() + "/mod");
        module.setTaskProviderApiUriPath("/task-api");
        module.setWorkflowProviderApiUriPath("/workflow-api");
        module.setAccessibleToGroups(List.of("clerks"));
        final var credentials = Base64.getEncoder().encodeToString("bpms-api:local-bpms-api-password".getBytes());
        final var answer = HttpClient.newHttpClient().send(
            HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/bpms/api/v1_1/workflow-module/proxied"))
                .header("Authorization", "Basic " + credentials)
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString(JSON.writeValueAsString(module)))
                .build(),
            BodyHandlers.ofString());
        assertThat(answer.statusCode()).as(answer.body()).isBetween(200, 204);
    }

    /** A browser which keeps the cookie of the cockpit once it has logged in at Keycloak. */
    private final class Browser {

        private final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(new BrowserCookies())
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

        Browser loginAs(final String user) throws Exception {
            var answer = send(HttpRequest.newBuilder(uri("/")).header("Accept", "text/html"));
            while (answer.statusCode() == 302) {
                answer = send(HttpRequest.newBuilder(uri("/").resolve(answer.headers().firstValue("Location").orElseThrow()))
                    .header("Accept", "text/html"));
            }
            final var form = ACTION_OF_THE_LOGIN_FORM.matcher(new String(answer.body()));
            assertThat(form.find()).as("login form of Keycloak").isTrue();
            answer = send(HttpRequest.newBuilder(URI.create(form.group(1).replace("&amp;", "&")))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString("username=" + user + "&password=" + user)));
            assertThat(answer.statusCode()).isEqualTo(302);
            send(HttpRequest.newBuilder(URI.create(answer.headers().firstValue("Location").orElseThrow())));
            return this;
        }

        HttpResponse<byte[]> get(final String path, final String... headers) throws Exception {
            final var request = HttpRequest.newBuilder(uri(path));
            if (headers.length > 0) {
                request.headers(headers);
            }
            return send(request);
        }

        private HttpResponse<byte[]> send(final HttpRequest.Builder request) throws IOException, InterruptedException {
            return client.send(request.build(), BodyHandlers.ofByteArray());
        }

        private URI uri(final String path) {
            return URI.create("http://localhost:" + port + path);
        }

    }

}
