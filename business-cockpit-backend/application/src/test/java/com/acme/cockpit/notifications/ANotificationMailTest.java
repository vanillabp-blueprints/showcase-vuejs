package com.acme.cockpit.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.BrowserCookies;
import com.acme.cockpit.CockpitApplication;
import io.vanillabp.cockpit.bpms.api.v1_1.RegisterWorkflowModuleEvent;
import io.vanillabp.cockpit.bpms.api.v1_1.UserTaskCreatedEvent;
import io.vanillabp.cockpit.bpms.api.v1_1.WorkflowCreatedEvent;
import io.vanillabp.cockpit.users.model.User;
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
import org.bson.Document;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;
import tools.jackson.databind.json.JsonMapper;

/**
 * Proves BE-016 against the whole application and a Mailpit: a clerk asks for mails in the settings
 * of the notifications and gets one in Mailpit when a task of their group is reported. The link
 * in the mail names the page of the task with the path of the interview, in the language of the reader
 * (the configuration of the paths belongs to TF-014).
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(classes = CockpitApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class ANotificationMailTest {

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

    private static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.21.8")
        .withExposedPorts(1025, 8025)
        .waitingFor(Wait.forHttp("/api/v1/messages").forPort(8025));

    private static final Pattern ACTION_OF_THE_LOGIN_FORM = Pattern.compile("<form[^>]*action=\"([^\"]*)\"");

    private static final JsonMapper JSON = JsonMapper.builder().findAndAddModules().build();

    @BeforeAll
    static void startTheServices() {
        MONGODB.start();
        KEYCLOAK.start();
        MAILPIT.start();
    }

    @DynamicPropertySource
    static void tellTheApplicationWhereTheServicesAre(final DynamicPropertyRegistry properties) {
        properties.add("spring.mongodb.uri", MONGODB::getReplicaSetUrl);
        properties.add("spring.security.oauth2.client.provider.keycloak.issuer-uri",
            () -> keycloakUri() + "/realms/business-cockpit");
        properties.add("spring.mail.host", MAILPIT::getHost);
        properties.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
        properties.add("business-cockpit.notification.interval", () -> "PT1S");
        properties.add("business-cockpit.user-directory.keycloak.server-url", ANotificationMailTest::keycloakUri);
    }

    private static String keycloakUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
    }

    @Autowired
    private ApplicationContext application;

    @LocalServerPort
    private int port;

    @Test
    void aClerkWhoAskedForMailsGetsOneInMailpitWithALinkToTheTask() throws Exception {
        aClerkAsksForMails();
        reportOneCaseAndOneTask("mail-task-1");

        final var mail = waitForAMailAbout("mail-task-1");
        assertThat(mail).contains("Check the order");
        assertThat(mail).containsPattern("http://localhost:\\d+/tasks/mail-task-1");
    }

    // 'it' has no path of its own, so its reader gets the default one.
    @ParameterizedTest
    @CsvSource({"en,tasks", "de,aufgaben", "fr,taches", "es,tareas", "it,tasks"})
    void theLinkInAMailHasThePathOfTheLanguageOfItsReader(final String language, final String path) throws Exception {
        aClerkAsksForMails();
        // The cockpit has no screen for this. It reads the language of a mail from the document of the user.
        final var changed = application.getBean(MongoTemplate.class).updateFirst(
            Query.query(Criteria.where("_id").is("clerk")), Update.update("locale", language), User.class);
        assertThat(changed.getMatchedCount()).as("documents of the user clerk").isEqualTo(1);
        final var taskId = "mail-task-in-" + language;
        reportOneCaseAndOneTask(taskId);

        assertThat(waitForAMailAbout(taskId)).containsPattern("http://localhost:\\d+/" + path + "/" + taskId);
    }

    private void aClerkAsksForMails() throws Exception {
        final var clerk = new Browser("clerk");
        // The cockpit knows a user as a recipient once the user interface has asked who is logged in.
        assertThat(clerk.get("/gui/api/v1/app/current-user").statusCode()).isEqualTo(200);
        assertThat(clerk.get("/gui/api/v1/notifications/media").body()).contains("email");
        assertThat(clerk.put("/gui/api/v1/notifications/recipient-config/email",
            "{\"emailAddress\":\"clara.clerk@acme.test\"}").statusCode()).isBetween(200, 204);
        assertThat(clerk.put("/gui/api/v1/notifications/config",
            "{\"globalAllViaMedium\":{\"email\":true}}").statusCode()).isBetween(200, 204);

        waitUntilThePollerHasItsFirstCycle();
    }

    // The first cycle of the poller only notes the time. A task reported before it counts as known already.
    private void waitUntilThePollerHasItsFirstCycle() throws Exception {
        final var mongo = application.getBean(MongoTemplate.class);
        final var end = System.currentTimeMillis() + 30_000;
        while (mongo.findAll(Document.class, "notification_poll_state").stream().noneMatch(state -> state.get("cursor") != null)) {
            assertThat(System.currentTimeMillis()).as("the poller ran a first cycle").isLessThan(end);
            Thread.sleep(200);
        }
    }

    private String waitForAMailAbout(final String taskId) throws Exception {
        final var end = System.currentTimeMillis() + 60_000;
        while (System.currentTimeMillis() < end) {
            final var found = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025)
                    + "/api/v1/search?query=to:clara.clerk@acme.test%20" + taskId)).build(),
                BodyHandlers.ofString()).body();
            final var id = Pattern.compile("\"ID\"\\s*:\\s*\"([^\"]+)\"").matcher(found);
            if (id.find()) {
                return HttpClient.newHttpClient().send(
                    HttpRequest.newBuilder(URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025)
                        + "/api/v1/message/" + id.group(1))).build(),
                    BodyHandlers.ofString()).body();
            }
            Thread.sleep(1000);
        }
        throw new AssertionError("no mail about " + taskId + " in Mailpit");
    }

    private void reportOneCaseAndOneTask(final String taskId) throws Exception {
        final var module = new RegisterWorkflowModuleEvent();
        module.setUri("http://localhost:9/orders");
        module.setTaskProviderApiUriPath("/task-api");
        module.setWorkflowProviderApiUriPath("/workflow-api");
        module.setAccessibleToGroups(List.of("clerks"));
        reportToBpmsApi("/workflow-module/orders", "POST", module);

        final var now = OffsetDateTime.now();
        final var workflow = new WorkflowCreatedEvent("created-case-of-" + taskId, "case-of-" + taskId, now, "orders", "order", "/case", "ES_MODULES");
        workflow.setTitle(Map.of("en", "Order of goods"));
        workflow.setBusinessId("B-1");
        workflow.setAccessibleToGroups(List.of("clerks"));
        reportToBpmsApi("/workflow/created", "POST", workflow);

        final var reportedNow = OffsetDateTime.now();
        final var task = new UserTaskCreatedEvent("created-" + taskId, taskId, reportedNow, "order",
            Map.of("en", "Check the order"), "check", "/task", "ES_MODULES");
        task.setWorkflowModuleId("orders");
        task.setWorkflowId("case-of-" + taskId);
        task.setWorkflowTitle(Map.of("en", "Order of goods"));
        task.setBusinessId("B-1");
        task.setCandidateGroups(List.of("clerks"));
        task.setDueDate(reportedNow.plusDays(1));
        reportToBpmsApi("/usertask/created", "POST", task);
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

        HttpResponse<String> put(final String path, final String body) throws Exception {
            return send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString(body)));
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
