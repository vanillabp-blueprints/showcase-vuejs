package com.acme.cockpit.operations;

import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.BrowserCookies;
import com.acme.cockpit.CockpitApplication;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;

/**
 * Proves BE-037 against the whole application: the platform asks the health and the probes without
 * a login, every other actuator endpoint needs the user of operations, and a user of the cockpit
 * gets none of them. Liveness stays up while MongoDB is gone, and readiness goes down until it is
 * back.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(classes = CockpitApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class TheActuatorTest {

    private static final String OPERATIONS = "operations:local-operations-password";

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

    @BeforeAll
    static void startTheServices() {
        MONGODB.start();
        KEYCLOAK.start();
    }

    @DynamicPropertySource
    static void tellTheApplicationWhereTheServicesAre(final DynamicPropertyRegistry properties) {
        // Short timeouts, so the health of MongoDB says DOWN within seconds once MongoDB stops
        // answering, and not after the driver's default of 30 seconds or never.
        properties.add("spring.mongodb.uri", () -> withOptions(MONGODB.getReplicaSetUrl(),
            "serverSelectionTimeoutMS=2000&connectTimeoutMS=2000&socketTimeoutMS=2000"));
        properties.add("spring.security.oauth2.client.provider.keycloak.issuer-uri",
            () -> keycloakUri() + "/realms/business-cockpit");
        properties.add("business-cockpit.user-directory.keycloak.server-url", TheActuatorTest::keycloakUri);
    }

    private static String withOptions(final String uri, final String options) {
        return uri + (uri.contains("?") ? "&" : "?") + options;
    }

    private static String keycloakUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
    }

    @LocalServerPort
    private int port;

    private final HttpClient client = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    @Test
    void theHealthAnswersWithoutALoginAndShowsNoDetails() throws Exception {
        final var health = send("GET", "/actuator/health", null);

        assertThat(health.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(health.body()).contains("\"status\":\"UP\"").doesNotContain("components", "details");
    }

    @Test
    void theProbesAnswerWithoutALogin() throws Exception {
        assertThat(send("GET", "/actuator/health/liveness", null).statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(send("GET", "/actuator/health/readiness", null).statusCode()).isEqualTo(HttpStatus.OK.value());
    }

    @Test
    void everyOtherEndpointAsksForTheBasicLoginOfOperations() throws Exception {
        for (final var path : new String[] { "/actuator", "/actuator/userdirectorycache", "/actuator/env",
                "/actuator/beans" }) {
            final var answer = send("GET", path, null);
            assertThat(answer.statusCode()).as(path).isEqualTo(HttpStatus.UNAUTHORIZED.value());
            assertThat(answer.headers().firstValue(HttpHeaders.WWW_AUTHENTICATE)).as(path)
                .hasValueSatisfying(value -> assertThat(value).startsWith("Basic realm=\"Actuator\""));
        }
        assertThat(send("DELETE", "/actuator/userdirectorycache", null).statusCode())
            .isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(send("DELETE", "/actuator/userdirectorycache", "operations:wrong").statusCode())
            .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void theUserOfOperationsEmptiesTheCacheOfTheUserDirectory() throws Exception {
        assertThat(send("DELETE", "/actuator/userdirectorycache", OPERATIONS).statusCode())
            .isEqualTo(HttpStatus.NO_CONTENT.value());
    }

    @Test
    void anEndpointWhichIsNotExposedIsRefusedToTheUserOfOperations() throws Exception {
        assertThat(send("GET", "/actuator/env", OPERATIONS).statusCode()).isEqualTo(HttpStatus.FORBIDDEN.value());
        assertThat(send("GET", "/actuator/beans", OPERATIONS).statusCode()).isEqualTo(HttpStatus.FORBIDDEN.value());
    }

    @Test
    void aUserOfTheCockpitGetsNoActuatorEndpointButTheHealth() throws Exception {
        final var clerk = new Browser("clerk");
        assertThat(clerk.send("GET", "/gui/api/v1/app/current-user").statusCode())
            .as("the login of the clerk works").isEqualTo(HttpStatus.OK.value());

        assertThat(clerk.send("DELETE", "/actuator/userdirectorycache").statusCode())
            .isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(clerk.send("GET", "/actuator").statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(clerk.send("GET", "/actuator/health").statusCode()).isEqualTo(HttpStatus.OK.value());
    }

    @Test
    void livenessStaysUpAndReadinessGoesDownWhileMongoDbIsGone() throws Exception {
        final var docker = MONGODB.getDockerClient();
        docker.pauseContainerCmd(MONGODB.getContainerId()).exec();
        try {
            final var liveness = send("GET", "/actuator/health/liveness", null);
            assertThat(liveness.statusCode()).isEqualTo(HttpStatus.OK.value());
            assertThat(liveness.body()).contains("\"status\":\"UP\"");

            final var readiness = send("GET", "/actuator/health/readiness", null);
            assertThat(readiness.statusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE.value());
            assertThat(readiness.body()).contains("\"status\":\"DOWN\"");
        } finally {
            docker.unpauseContainerCmd(MONGODB.getContainerId()).exec();
        }

        assertThat(readinessIsBackWithin(Duration.ofSeconds(60))).as("readiness after MongoDB is back").isTrue();
    }

    private boolean readinessIsBackWithin(final Duration time) throws Exception {
        final var end = Instant.now().plus(time);
        while (Instant.now().isBefore(end)) {
            if (send("GET", "/actuator/health/readiness", null).statusCode() == HttpStatus.OK.value()) {
                return true;
            }
            Thread.sleep(500);
        }
        return false;
    }

    private HttpResponse<String> send(final String method, final String path, final String credentials)
            throws IOException, InterruptedException {
        final var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
            .timeout(Duration.ofSeconds(30))
            .method(method, BodyPublishers.noBody());
        if (credentials != null) {
            request.header(HttpHeaders.AUTHORIZATION,
                "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes()));
        }
        return client.send(request.build(), BodyHandlers.ofString());
    }

    /** A browser which has logged in at Keycloak and keeps the cookie of the cockpit. */
    private final class Browser {

        private final HttpClient browser = HttpClient.newBuilder()
            .cookieHandler(new BrowserCookies())
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

        Browser(final String user) throws Exception {
            var answer = send(HttpRequest.newBuilder(uri("/")).header("Accept", "text/html"));
            while (answer.statusCode() == HttpStatus.FOUND.value()) {
                answer = send(HttpRequest.newBuilder(uri("/").resolve(answer.headers().firstValue("Location").orElseThrow()))
                    .header("Accept", "text/html"));
            }
            final var form = ACTION_OF_THE_LOGIN_FORM.matcher(answer.body());
            assertThat(form.find()).as("login form of Keycloak").isTrue();
            answer = send(HttpRequest.newBuilder(URI.create(form.group(1).replace("&amp;", "&")))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString("username=" + user + "&password=" + user)));
            assertThat(answer.statusCode()).isEqualTo(HttpStatus.FOUND.value());
            send(HttpRequest.newBuilder(URI.create(answer.headers().firstValue("Location").orElseThrow())));
        }

        HttpResponse<String> send(final String method, final String path) throws Exception {
            return send(HttpRequest.newBuilder(uri(path)).method(method, BodyPublishers.noBody()));
        }

        private HttpResponse<String> send(final HttpRequest.Builder request) throws IOException, InterruptedException {
            return browser.send(request.build(), BodyHandlers.ofString());
        }

        private URI uri(final String path) {
            return URI.create("http://localhost:" + port + path);
        }

    }

}
