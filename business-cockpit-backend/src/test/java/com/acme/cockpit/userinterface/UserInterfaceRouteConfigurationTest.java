package com.acme.cockpit.userinterface;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.context.annotation.UserConfigurations;
import org.springframework.boot.restclient.autoconfigure.RestClientAutoConfiguration;
import org.springframework.cloud.gateway.server.mvc.GatewayServerMvcAutoConfiguration;
import org.springframework.cloud.gateway.server.mvc.filter.FilterAutoConfiguration;
import org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctionAutoConfiguration;
import org.springframework.cloud.gateway.server.mvc.predicate.PredicateAutoConfiguration;
import org.springframework.boot.test.context.assertj.AssertableWebApplicationContext;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.ServerResponse;

class UserInterfaceRouteConfigurationTest {

    private HttpServer userInterface;

    private final List<String> askedPaths = new CopyOnWriteArrayList<>();

    @RestController
    static class GuiApi {

        @GetMapping("/gui/api/v1/app/info")
        String info() {
            return "answered by the controller";
        }

    }

    @Configuration
    @EnableWebMvc
    static class TheBackend {

        @Bean
        GuiApi guiApi() {
            return new GuiApi();
        }

        @Bean
        RouterFunction<ServerResponse> routeOfAWorkflowModule() {
            return org.springframework.web.servlet.function.RouterFunctions.route()
                .GET("/wm/module", request -> ServerResponse.ok().body("answered by a route"))
                .build();
        }

    }

    @BeforeEach
    void startTheUserInterface() throws IOException {
        userInterface = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        userInterface.createContext("/", exchange -> {
            askedPaths.add(exchange.getRequestURI().getPath());
            final var body = "the user interface".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        userInterface.start();
    }

    @AfterEach
    void stopTheUserInterface() {
        userInterface.stop(0);
    }

    @Test
    void withTheAddressAnUnknownPathReachesTheUserInterface() {
        runnerWithTheAddress().run(context -> {
            mockMvc(context).perform(get("/tasks/4711")).andExpect(status().isOk())
                .andExpect(content().string("the user interface"));
            mockMvc(context).perform(get("/assets/main-1234.js")).andExpect(status().isOk());
            assertThat(askedPaths).containsExactly("/tasks/4711", "/assets/main-1234.js");
        });
    }

    @Test
    void theControllersAndTheRoutesOfTheModulesAreAskedFirst() {
        runnerWithTheAddress().run(context -> {
            mockMvc(context).perform(get("/gui/api/v1/app/info"))
                .andExpect(content().string("answered by the controller"));
            mockMvc(context).perform(get("/wm/module"))
                .andExpect(content().string("answered by a route"));
            assertThat(askedPaths).isEmpty();
        });
    }

    @Test
    void onlyAGetIsPassedOn() {
        runnerWithTheAddress().run(context -> {
            mockMvc(context).perform(post("/tasks/4711")).andExpect(status().is4xxClientError());
            assertThat(askedPaths).isEmpty();
        });
    }

    @Test
    void withoutTheAddressThereIsNoRoute() {
        new WebApplicationContextRunner()
            .withConfiguration(UserConfigurations.of(TheBackend.class, UserInterfaceRouteConfiguration.class))
            .run(context -> {
                assertThat(context).doesNotHaveBean("userInterfaceRoute");
                mockMvc(context).perform(get("/tasks/4711")).andExpect(status().isNotFound());
                assertThat(askedPaths).isEmpty();
            });
    }

    private WebApplicationContextRunner runnerWithTheAddress() {
        return new WebApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                RestClientAutoConfiguration.class,
                GatewayServerMvcAutoConfiguration.class,
                HandlerFunctionAutoConfiguration.class,
                FilterAutoConfiguration.class,
                PredicateAutoConfiguration.class))
            .withConfiguration(UserConfigurations.of(TheBackend.class, UserInterfaceRouteConfiguration.class))
            .withPropertyValues("user-interface.uri=http://127.0.0.1:" + userInterface.getAddress().getPort());
    }

    private static MockMvc mockMvc(final AssertableWebApplicationContext context) {
        return MockMvcBuilders.webAppContextSetup(context.getSourceApplicationContext()).build();
    }

}
