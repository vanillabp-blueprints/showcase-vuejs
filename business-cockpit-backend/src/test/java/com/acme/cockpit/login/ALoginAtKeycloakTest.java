package com.acme.cockpit.login;

import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.BrowserCookies;
import com.acme.cockpit.CockpitApplication;
import io.vanillabp.cockpit.support.security.jwt.JwtUserDetailsProvider;
import io.vanillabp.cockpit.support.security.usercontext.UserDirectoryService;
import io.vanillabp.cockpit.users.model.PersonAndGroupApiMapper;
import io.vanillabp.cockpit.users.model.PersonAndGroupMapper;
import io.vanillabp.integration.test.utils.CapturedOutput;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.Filter;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CopyOnWriteArrayList;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;

/**
 * Starts the whole application against MongoDB and the Keycloak of the local realm, and logs in
 * the way a browser does. The checklist ids it proves are BE-005 (the chain of the GUI API),
 * BE-007 (login at the provider), BE-008 (401 without a login), BE-010 (the cookie is the only
 * credential), BE-011 (users and mappers), BE-013 (the realm of the local Keycloak), BE-017 (title,
 * 401 for a list, redirect to the provider), BE-027 (the user directory of the realm), BE-032 and
 * AUTH-007 (the logout at the provider), AUTH-009 (a deep link survives the login) and BE-033
 * (a closed update stream), and PKG-024 (the route to the user interface, here a stand-in for the nginx, is
 * behind the login and after the controllers). The start log proves for BE-006 that no chain is missing.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(classes = CockpitApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class ALoginAtKeycloakTest {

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

    private static final List<String> PATHS_ASKED_AT_THE_USER_INTERFACE = new CopyOnWriteArrayList<>();

    private static HttpServer userInterface;

    @BeforeAll
    static void startTheServices() throws IOException {
        userInterface = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        userInterface.createContext("/", exchange -> {
            PATHS_ASKED_AT_THE_USER_INTERFACE.add(exchange.getRequestURI().getPath());
            final var body = "the user interface".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        userInterface.start();
        MONGODB.start();
        KEYCLOAK.start();
    }

    @AfterAll
    static void stopTheUserInterface() {
        userInterface.stop(0);
    }

    @DynamicPropertySource
    static void tellTheApplicationWhereTheServicesAre(final DynamicPropertyRegistry properties) {
        properties.add("spring.mongodb.uri", MONGODB::getReplicaSetUrl);
        properties.add("user-interface.uri", () -> "http://127.0.0.1:" + userInterface.getAddress().getPort());
        properties.add("spring.security.oauth2.client.provider.keycloak.issuer-uri",
            () -> keycloakUri() + "/realms/business-cockpit");
        properties.add("business-cockpit.user-directory.keycloak.server-url", ALoginAtKeycloakTest::keycloakUri);
    }

    private static String keycloakUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private ApplicationContext application;

    private final BrowserCookies cookies = new BrowserCookies();

    private final HttpClient browser = HttpClient.newBuilder()
        .cookieHandler(cookies)
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    @Test
    void theStartLogNamesNoMissingChain(final CapturedOutput log) {
        assertThat(log.getAll())
            .contains("Started ALoginAtKeycloakTest")
            .doesNotContain("has no security chain named");
    }

    @Test
    void aRequestOfTheGuiApiWithoutLoginAnswers401AndIsNotRedirected() throws Exception {
        final var answer = get("/gui/api/v1/app/current-user/settings");

        assertThat(answer.statusCode()).isEqualTo(401);
        assertThat(answer.headers().firstValue("Location")).isEmpty();
    }

    @Test
    void theQuestionForTheCurrentUserAnswers401WithoutLogin() throws Exception {
        final var answer = get("/gui/api/v1/app/current-user");

        assertThat(answer.statusCode()).isEqualTo(401);
        assertThat(answer.headers().firstValue("Location")).isEmpty();
    }

    @Test
    void theInformationAboutTheApplicationIsOpenToEverybody() throws Exception {
        assertThat(get("/gui/api/v1/app/info").statusCode()).isEqualTo(200);
    }

    @Test
    void theTitleComesFromTheInformationAboutTheApplication() throws Exception {
        final var information = get("/gui/api/v1/app/info");

        assertThat(information.body())
            .containsPattern("\"titleShort\"\\s*:\\s*\"Cockpit\"")
            .containsPattern("\"titleLong\"\\s*:\\s*\"Business Cockpit\"");
    }

    @Test
    void aListWithoutLoginAnswers401() throws Exception {
        final var answer = get("/gui/api/v1/usertask");

        assertThat(answer.statusCode()).isEqualTo(401);
        assertThat(answer.headers().firstValue("Location")).isEmpty();
    }

    @Test
    void aPageWithoutLoginIsSentOnToTheProvider() throws Exception {
        final var answer = send(HttpRequest.newBuilder(uri("/")).header("Accept", "text/html"));

        assertThat(answer.statusCode()).isEqualTo(302);
        assertThat(answer.headers().firstValue("Location").orElseThrow()).contains("/oauth2/authorization/keycloak");
    }

    @Test
    void aBrowserWithoutLoginIsSentToTheProviderAndComesBackWithTheCookieOfTheCockpit() throws Exception {
        logInAs("clerk", "clerk");

        assertThat(cookies.getCookieStore().getCookies())
            .anyMatch(cookie -> cookie.getName().equals("bc"));
        final var currentUser = get("/gui/api/v1/app/current-user");
        assertThat(currentUser.statusCode()).isEqualTo(200);
        assertThat(currentUser.body())
            .containsPattern("\"id\"\\s*:\\s*\"clerk\"")
            .containsPattern("\"displayShort\"\\s*:\\s*\"Clerk, C\\.\"")
            .containsPattern("\"id\"\\s*:\\s*\"clerks\"");
    }

    @Test
    void theTokenOfTheCockpitIsReadFromItsCookieOnly() throws Exception {
        logInAs("clerk", "clerk");
        final var token = cookies.getCookieStore().getCookies().stream()
            .filter(cookie -> cookie.getName().equals("bc"))
            .findFirst().orElseThrow().getValue();

        final var withoutTheCookie = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build()
            .send(HttpRequest.newBuilder(uri("/gui/api/v1/app/current-user/settings"))
                .header("Authorization", "Bearer " + token).build(), BodyHandlers.ofString());

        assertThat(withoutTheCookie.statusCode()).isEqualTo(401);
    }

    @Test
    void theApplicationBringsTheBeansTheLibraryNeeds() {
        assertThat(application.getBean("userDetailsProvider")).isInstanceOf(JwtUserDetailsProvider.class);
        assertThat(application.getBean(PersonAndGroupApiMapper.class)).isNotNull();
        assertThat(application.getBean(PersonAndGroupMapper.class)).isNotNull();
        assertThat(application.getBeansOfType(UserDirectoryService.class)).hasSize(1);
    }

    @Test
    void aUserCanBeSearchedInTheDirectoryOfTheRealm() {
        final var directory = application.getBean(UserDirectoryService.class);

        assertThat(directory.findUsers("cler"))
            .extracting(user -> user.getId())
            .containsExactly("clerk");
    }

    @Test
    void theIdTokenIsKeptInACookieOfItsOwn() throws Exception {
        logInAs("clerk", "clerk");

        assertThat(cookies.getCookieStore().getCookies())
            .filteredOn(cookie -> cookie.getName().equals("bc-id-token"))
            .singleElement()
            .satisfies(cookie -> {
                assertThat(cookie.isHttpOnly()).isTrue();
                assertThat(cookie.getPath()).isEqualTo("/logout");
            });
    }

    @Test
    void theLogoutEndsTheSessionAtTheProvider() throws Exception {
        logInAs("clerk", "clerk");

        final var logout = get("/logout");

        assertThat(logout.statusCode()).isEqualTo(302);
        final var endOfSession = logout.headers().firstValue("Location").orElseThrow();
        assertThat(endOfSession)
            .startsWith(keycloakUri() + "/realms/business-cockpit/protocol/openid-connect/logout")
            .contains("id_token_hint=")
            .contains("client_id=business-cockpit")
            .contains("post_logout_redirect_uri=http://localhost:" + port + "/");
        assertThat(logout.headers().allValues("Set-Cookie"))
            .anyMatch(cookie -> cookie.startsWith("bc=;") && cookie.contains("Expires=Thu, 01 Jan 1970"))
            .anyMatch(cookie -> cookie.startsWith("bc-id-token=") && cookie.contains("Max-Age=0"));
        final var backAtTheCockpit = send(HttpRequest.newBuilder(URI.create(endOfSession)));
        assertThat(backAtTheCockpit.statusCode()).isEqualTo(302);
        assertThat(backAtTheCockpit.headers().firstValue("Location").orElseThrow())
            .isEqualTo("http://localhost:" + port + "/");
    }

    @Test
    void aReloadAfterTheLogoutAsksForANewLogin() throws Exception {
        logInAs("clerk", "clerk");
        final var logout = get("/logout");
        send(HttpRequest.newBuilder(URI.create(logout.headers().firstValue("Location").orElseThrow())));

        final var reload = followRedirectsUntilTheLoginForm(
            send(HttpRequest.newBuilder(uri("/")).header("Accept", "text/html")));

        assertThat(reload.body()).containsPattern(ACTION_OF_THE_LOGIN_FORM);
    }

    @Test
    void aClosedUpdateStreamWritesNoAuthenticationErrorIntoTheLog(final CapturedOutput log) throws Exception {
        logInAs("clerk", "clerk");
        final var stream = browser.send(
            HttpRequest.newBuilder(uri("/gui/api/v1/updates")).header("Accept", "text/event-stream").build(),
            BodyHandlers.ofInputStream());
        assertThat(stream.statusCode()).isEqualTo(200);

        // The browser closes the tab while the stream is open.
        stream.body().close();
        Thread.sleep(3000);

        assertThat(log.getAll())
            .doesNotContain("AuthenticationCredentialsNotFoundException")
            .doesNotContain("Servlet container error notification for disconnected client");
    }

    /**
     * Tomcat dispatches a request once more when a browser has closed an open update stream. The
     * chain checked that request already, and the login is not known on the second dispatch.
     */
    @ParameterizedTest
    @EnumSource(value = DispatcherType.class, names = { "ASYNC", "ERROR", "INCLUDE" })
    void aLaterDispatchOfACheckedRequestIsLetThrough(final DispatcherType dispatch) throws Exception {
        final var request = new MockHttpServletRequest("GET", "/gui/api/v1/updates");
        request.setServletPath("/gui/api/v1/updates");
        request.setDispatcherType(dispatch);
        final var whatFollowsTheChain = new MockFilterChain();

        application.getBean("springSecurityFilterChain", Filter.class)
            .doFilter(request, new MockHttpServletResponse(), whatFollowsTheChain);

        assertThat(whatFollowsTheChain.getRequest()).as("the request passes the chain").isNotNull();
    }

    @Test
    void aDeepLinkSurvivesTheLogin() throws Exception {
        final var backAtTheCockpit = logInAs("clerk", "clerk", "/some/screen?filter=open");

        assertThat(backAtTheCockpit.headers().firstValue("Location").orElseThrow())
            .contains("/some/screen?filter=open");
    }

    @Test
    void anUnknownPathIsAnsweredByTheUserInterfaceOnlyAfterTheLogin() throws Exception {
        PATHS_ASKED_AT_THE_USER_INTERFACE.clear();
        final var withoutLogin = send(HttpRequest.newBuilder(uri("/tasks/4711")).header("Accept", "text/html"));
        assertThat(withoutLogin.statusCode()).isEqualTo(302);
        assertThat(PATHS_ASKED_AT_THE_USER_INTERFACE).isEmpty();

        logInAs("clerk", "clerk");
        final var withLogin = get("/tasks/4711");

        assertThat(withLogin.statusCode()).isEqualTo(200);
        assertThat(withLogin.body()).isEqualTo("the user interface");
        assertThat(PATHS_ASKED_AT_THE_USER_INTERFACE).containsExactly("/tasks/4711");
    }

    @Test
    void aPathOfTheCockpitIsNotPassedOnToTheUserInterface() throws Exception {
        PATHS_ASKED_AT_THE_USER_INTERFACE.clear();
        logInAs("clerk", "clerk");

        assertThat(get("/gui/api/v1/app/current-user").body()).containsPattern("\"id\"\\s*:\\s*\"clerk\"");
        assertThat(PATHS_ASKED_AT_THE_USER_INTERFACE).isEmpty();
    }

    private void logInAs(final String user, final String password) throws Exception {
        logInAs(user, password, "/");
    }

    private HttpResponse<String> logInAs(final String user, final String password, final String page)
            throws Exception {
        var answer = send(HttpRequest.newBuilder(uri(page)).header("Accept", "text/html"));
        assertThat(answer.statusCode()).as("page without login: %s", answer.headers()).isEqualTo(302);
        answer = followRedirectsUntilTheLoginForm(answer);
        final var loginForm = ACTION_OF_THE_LOGIN_FORM.matcher(answer.body());
        assertThat(loginForm.find()).as("login form of Keycloak in %s", answer.body()).isTrue();
        final var action = loginForm.group(1).replace("&amp;", "&");
        answer = send(HttpRequest.newBuilder(URI.create(action))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString("username=" + user + "&password=" + password)));
        // The answer sends the browser back to the cockpit, which writes the cookie.
        assertThat(answer.statusCode()).isEqualTo(302);
        final var backAtTheCockpit = send(HttpRequest.newBuilder(
            URI.create(answer.headers().firstValue("Location").orElseThrow())));
        assertThat(backAtTheCockpit.statusCode()).isEqualTo(302);
        return backAtTheCockpit;
    }

    private HttpResponse<String> followRedirectsUntilTheLoginForm(final HttpResponse<String> redirect)
            throws IOException, InterruptedException {
        var answer = redirect;
        while (answer.statusCode() == 302) {
            answer = send(HttpRequest.newBuilder(
                uri("/").resolve(answer.headers().firstValue("Location").orElseThrow()))
                .header("Accept", "text/html"));
        }
        return answer;
    }

    private HttpResponse<String> get(final String path) throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path)));
    }

    private HttpResponse<String> send(final HttpRequest.Builder request) throws IOException, InterruptedException {
        return browser.send(request.build(), BodyHandlers.ofString());
    }

    private URI uri(final String path) {
        return URI.create("http://localhost:" + port + path);
    }

}
