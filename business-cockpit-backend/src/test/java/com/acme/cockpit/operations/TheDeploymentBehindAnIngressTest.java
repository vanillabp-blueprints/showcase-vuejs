package com.acme.cockpit.operations;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/**
 * Proves BE-038. Both settings for a deployment behind an ingress depend on the addresses of that
 * ingress, so the shared configuration sets neither, and the README tells the deployment how.
 */
class TheDeploymentBehindAnIngressTest {

    private static final Path CONFIGURATION = Path.of("src", "main", "resources", "config", "application.yaml");

    private static final Path README = Path.of("README.md");

    @Test
    void theSharedConfigurationTrustsNoForwardedHeaders() throws Exception {
        assertThat(Files.readString(CONFIGURATION)).doesNotContain("forward-headers-strategy", "trusted-proxies");
    }

    @Test
    void theReadmeNamesBothSettingsWithTheWarning() throws Exception {
        // The README wraps its lines, so the test reads it as one line.
        assertThat(Files.readString(README).replaceAll("\\s+", " "))
            .contains("server.forward-headers-strategy")
            .contains("spring.cloud.gateway.server.webmvc.trusted-proxies")
            .contains("Never set it to `.*`")
            .contains("never derives its id from `X-Forwarded-Prefix`")
            .contains("https://github.com/vanillabp/business-cockpit/wiki/Connecting-a-workflow-module");
    }

}
