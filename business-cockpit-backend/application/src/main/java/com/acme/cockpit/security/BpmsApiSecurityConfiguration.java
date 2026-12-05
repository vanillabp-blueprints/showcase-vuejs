package com.acme.cockpit.security;

import io.vanillabp.cockpit.bpms.BpmsApiAuthority;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.NullSecurityContextRepository;

/**
 * The workflow modules report to the BPMS API with one user. They log in on every request, so
 * nothing of the login is kept between two requests.
 */
@Configuration
public class BpmsApiSecurityConfiguration {

    private static final String[] BPMS_API_PATHS = { "/bpms/api/v1/**", "/bpms/api/v1_1/**" };

    @Bean
    @Order(1)
    public SecurityFilterChain bpmsApiHttpSecurity(
            final HttpSecurity http,
            @Value("${bpms-api.realm-name}") final String realmName,
            @Value("${bpms-api.username}") final String username,
            @Value("${bpms-api.password}") final String password) throws Exception {

        final var reporter = User.withUsername(username)
            .password("{noop}" + password)
            .roles(BpmsApiAuthority.BPMS_API_ROLE)
            .build();

        return http
            .securityMatcher(BPMS_API_PATHS)
            .userDetailsService(new InMemoryUserDetailsManager(reporter))
            .authorizeHttpRequests(requests -> requests.anyRequest().hasRole(BpmsApiAuthority.BPMS_API_ROLE))
            .httpBasic(basic -> basic.realmName(realmName))
            .securityContext(context -> context.securityContextRepository(new NullSecurityContextRepository()))
            .csrf(AbstractHttpConfigurer::disable)
            .cors(Customizer.withDefaults())
            .build();
    }

}
