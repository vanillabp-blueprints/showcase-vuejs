package com.acme.cockpit.security;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.NullSecurityContextRepository;

/**
 * The actuator belongs to operations and not to the users of the cockpit. The platform asks the
 * health without a login. Everything else needs the one user of operations, on every request.
 */
@Configuration
public class ActuatorSecurityConfiguration {

    private static final String OPERATIONS_ROLE = "OPERATIONS";

    /** Has to be asked before the chain of the user interface, which takes every path. */
    @Bean
    @Order(98)
    public SecurityFilterChain actuatorHttpSecurity(
            final HttpSecurity http,
            @Value("${actuator.realm-name}") final String realmName,
            @Value("${actuator.username}") final String username,
            @Value("${actuator.password}") final String password) throws Exception {

        final var operations = User.withUsername(username)
            .password("{noop}" + password)
            .roles(OPERATIONS_ROLE)
            .build();

        return http
            .securityMatcher("/actuator/**")
            .userDetailsService(new InMemoryUserDetailsManager(operations))
            .authorizeHttpRequests(requests -> requests
                .requestMatchers(pathPattern("/actuator/health"), pathPattern("/actuator/health/**"))
                .permitAll()
                .requestMatchers(EndpointRequest.toAnyEndpoint())
                .hasRole(OPERATIONS_ROLE)
                // A path which is no exposed endpoint would reach the route to the user interface.
                .anyRequest()
                .denyAll())
            .httpBasic(basic -> basic.realmName(realmName))
            .securityContext(context -> context.securityContextRepository(new NullSecurityContextRepository()))
            .csrf(AbstractHttpConfigurer::disable)
            .build();
    }

}
