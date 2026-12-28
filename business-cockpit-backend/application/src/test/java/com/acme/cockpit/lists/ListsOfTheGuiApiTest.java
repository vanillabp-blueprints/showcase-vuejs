package com.acme.cockpit.lists;

import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.BrowserCookies;
import com.acme.cockpit.CockpitApplication;
import io.vanillabp.cockpit.bpms.api.v1_1.RegisterWorkflowModuleEvent;
import io.vanillabp.cockpit.bpms.api.v1_1.UserTaskCreatedEvent;
import io.vanillabp.cockpit.bpms.api.v1_1.WorkflowCreatedEvent;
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
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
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
 * Proves BE-020 and the sort paths of COL-021 against the whole application. A simulator of a
 * workflow module reports one case and one user task through the BPMS API, as a workflow module
 * does. The test then reads every list of the GUI API as two users: the clerk, who is in the group
 * the case and the task are visible to, and a visitor, who is in no group.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(classes = CockpitApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class ListsOfTheGuiApiTest {

    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    private static final GenericContainer<?> KEYCLOAK = new GenericContainer<>("quay.io/keycloak/keycloak:26.8.2")
        .withCopyFileToContainer(
            MountableFile.forHostPath(Path.of("..", "keycloak", "realm.json").toAbsolutePath()),
            "/opt/keycloak/data/import/realm.json")
        .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "admin")
        .withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", "admin")
        .withCommand("start-dev", "--import-realm")
        .withExposedPorts(8080)
        .waitingFor(Wait.forHttp("/realms/business-cockpit").forPort(8080).withStartupTimeout(Duration.ofMinutes(3)));

    private static final Pattern ACTION_OF_THE_LOGIN_FORM = Pattern.compile("<form[^>]*action=\"([^\"]*)\"");

    private static final JsonMapper JSON = JsonMapper.builder().findAndAddModules().build();

    @BeforeAll
    static void startTheServices() {
        MONGODB.start();
        KEYCLOAK.start();
    }

    @DynamicPropertySource
    static void tellTheApplicationWhereTheServicesAre(final DynamicPropertyRegistry properties) {
        properties.add("spring.mongodb.uri", MONGODB::getReplicaSetUrl);
        properties.add("spring.security.oauth2.client.provider.keycloak.issuer-uri",
            () -> keycloakUri() + "/realms/business-cockpit");
        properties.add("business-cockpit.user-directory.keycloak.server-url", ListsOfTheGuiApiTest::keycloakUri);
    }

    private static String keycloakUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
    }

    @LocalServerPort
    private int port;

    private static boolean reported;

    @Test
    void theClerkSeesTheCaseAndTheTaskAndTheVisitorSeesNothing() throws Exception {
        reportOneCaseAndOneTask();
        final var clerk = new Browser("clerk");
        final var visitor = new Browser("visitor");

        assertThat(clerk.post("/gui/api/v1/usertask", "{\"pageSize\":20,\"mode\":\"All\"}").body())
            .contains("Check the order");
        assertThat(visitor.post("/gui/api/v1/usertask", "{\"pageSize\":20,\"mode\":\"All\"}").body())
            .doesNotContain("Check the order");
        assertThat(clerk.post("/gui/api/v1/workflow", "{\"pageSize\":20,\"mode\":\"All\"}").body())
            .contains("Order of goods");
        assertThat(visitor.post("/gui/api/v1/workflow", "{\"pageSize\":20,\"mode\":\"All\"}").body())
            .doesNotContain("Order of goods");
        assertThat(clerk.get("/gui/api/v1/workflow-module").body()).contains("orders");
        assertThat(visitor.get("/gui/api/v1/workflow-module").body()).doesNotContain("orders");
    }

    @Test
    void theTasksOfTheCurrentUserAreTheOnesTheUserHasClaimed() throws Exception {
        reportOneCaseAndOneTask();

        final var answer = new Browser("clerk").post("/gui/api/v1/current-user/usertask",
            "{\"pageSize\":20,\"mode\":\"All\"}");

        assertThat(answer.statusCode()).isEqualTo(200);
        assertThat(answer.body()).doesNotContain("Check the order");
    }

    @Test
    void theColumnPathsOfTheListsAreAcceptedAsSortPaths() throws Exception {
        reportOneCaseAndOneTask();
        final var clerk = new Browser("clerk");

        for (final var path : List.of("workflowTitle.en", "title.en", "taskDefinition", "businessId", "dueDate",
                "assignee.sort", "candidateUsers.sort,candidateUsers.id", "note", "followUpDate", "endedAt")) {
            assertThat(clerk.post("/gui/api/v1/usertask",
                "{\"pageSize\":20,\"mode\":\"All\",\"sort\":\"" + path + "\"}").statusCode())
                .as("sort by %s", path).isEqualTo(200);
        }
        assertThat(clerk.post("/gui/api/v1/workflow",
            "{\"pageSize\":20,\"mode\":\"All\",\"sort\":\"title.en\"}").statusCode()).isEqualTo(200);
        assertThat(clerk.post("/gui/api/v1/usertask",
            "{\"pageSize\":20,\"mode\":\"All\",\"sort\":\"not a path\"}").statusCode()).isEqualTo(400);
    }

    private void reportOneCaseAndOneTask() throws Exception {
        if (reported) {
            return;
        }
        final var module = new RegisterWorkflowModuleEvent();
        module.setUri("http://localhost:9/orders");
        module.setTaskProviderApiUriPath("/task-api");
        module.setWorkflowProviderApiUriPath("/workflow-api");
        module.setAccessibleToGroups(List.of("clerks"));
        reportToBpmsApi("/workflow-module/orders", "POST", module);

        final var now = OffsetDateTime.now();
        final var workflow = new WorkflowCreatedEvent("evt-1", "case-1", now, "orders", "order", "/case", "ES_MODULES");
        workflow.setTitle(Map.of("en", "Order of goods"));
        workflow.setBusinessId("B-1");
        workflow.setAccessibleToGroups(List.of("clerks"));
        reportToBpmsApi("/workflow/created", "POST", workflow);

        final var task = new UserTaskCreatedEvent("evt-2", "task-1", now, "order",
            Map.of("en", "Check the order"), "check", "/task", "ES_MODULES");
        task.setWorkflowModuleId("orders");
        task.setWorkflowId("case-1");
        task.setWorkflowTitle(Map.of("en", "Order of goods"));
        task.setBusinessId("B-1");
        task.setCandidateGroups(List.of("clerks"));
        task.setDueDate(now.plusDays(1));
        reportToBpmsApi("/usertask/created", "POST", task);
        reported = true;
    }

    private void reportToBpmsApi(final String path, final String method, final Object event) throws Exception {
        final var credentials = Base64.getEncoder().encodeToString("bpms-api:local-bpms-api-password".getBytes());
        final var answer = HttpClient.newHttpClient().send(
            HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/bpms/api/v1_1" + path))
                .header("Authorization", "Basic " + credentials)
                .header("Content-Type", "application/json")
                .method(method, BodyPublishers.ofString(JSON.writeValueAsString(event)))
                .build(),
            BodyHandlers.ofString());
        assertThat(answer.statusCode()).as("%s %s: %s", method, path, answer.body()).isBetween(200, 204);
    }

    /** A browser which has logged in at Keycloak and keeps the cookie of the cockpit. */
    private final class Browser {

        private final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(new BrowserCookies())
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

        Browser(final String user) throws Exception {
            var answer = send(HttpRequest.newBuilder(uri("/")).header("Accept", "text/html"));
            while (answer.statusCode() == 302) {
                answer = send(HttpRequest.newBuilder(uri("/").resolve(answer.headers().firstValue("Location").orElseThrow()))
                    .header("Accept", "text/html"));
            }
            final var form = ACTION_OF_THE_LOGIN_FORM.matcher(answer.body());
            assertThat(form.find()).as("login form of Keycloak").isTrue();
            answer = send(HttpRequest.newBuilder(URI.create(form.group(1).replace("&amp;", "&")))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString("username=" + user + "&password=" + user)));
            assertThat(answer.statusCode()).isEqualTo(302);
            send(HttpRequest.newBuilder(URI.create(answer.headers().firstValue("Location").orElseThrow())));
        }

        HttpResponse<String> get(final String path) throws Exception {
            return send(HttpRequest.newBuilder(uri(path)));
        }

        HttpResponse<String> post(final String path, final String body) throws Exception {
            return send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString(body)));
        }

        private HttpResponse<String> send(final HttpRequest.Builder request) throws IOException, InterruptedException {
            return client.send(request.build(), BodyHandlers.ofString());
        }

        private URI uri(final String path) {
            return URI.create("http://localhost:" + port + path);
        }

    }

}
