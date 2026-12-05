package com.acme.cockpit.security;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

@SpringJUnitWebConfig(BpmsApiSecurityConfigurationTest.TheApplication.class)
@TestPropertySource(properties = {
    "bpms-api.realm-name=BPMS-API",
    "bpms-api.username=reporter",
    "bpms-api.password=secret" })
class BpmsApiSecurityConfigurationTest {

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import(BpmsApiSecurityConfiguration.class)
    static class TheApplication {

        @Bean
        Reports reports() {
            return new Reports();
        }

    }

    @RestController
    static class Reports {

        @GetMapping({ "/bpms/api/v1/ping", "/bpms/api/v1_1/ping" })
        String ping() {
            return "pong";
        }

    }

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void aRequestWithoutCredentialsIsAskedForBasicAuthentication() throws Exception {
        mockMvc.perform(get("/bpms/api/v1/ping"))
            .andExpect(status().isUnauthorized())
            .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Basic realm=\"BPMS-API\", charset=\"UTF-8\""));
    }

    @Test
    void theUserOfTheConfigurationMayReportOnBothVersions() throws Exception {
        mockMvc.perform(get("/bpms/api/v1/ping").with(basic("reporter", "secret")))
            .andExpect(status().isOk());
        mockMvc.perform(get("/bpms/api/v1_1/ping").with(basic("reporter", "secret")))
            .andExpect(status().isOk());
    }

    @Test
    void anotherPasswordIsRefused() throws Exception {
        mockMvc.perform(get("/bpms/api/v1/ping").with(basic("reporter", "wrong")))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void theLoginIsNotKeptBetweenRequests() throws Exception {
        mockMvc.perform(get("/bpms/api/v1/ping").with(basic("reporter", "secret")))
            .andExpect(request().sessionAttributeDoesNotExist("SPRING_SECURITY_CONTEXT"));
    }

    private static org.springframework.test.web.servlet.request.RequestPostProcessor basic(
            final String user, final String password) {
        return org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors
            .httpBasic(user, password);
    }

}
