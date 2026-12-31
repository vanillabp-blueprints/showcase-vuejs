package com.acme.cockpit.security;

import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.appInfoRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.assetsRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.currentUserRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.staticRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.updatesRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.workflowModulesProxyRequestMatcher;
import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import io.vanillabp.cockpit.config.properties.ApplicationProperties;
import io.vanillabp.cockpit.support.security.jwt.JwtAuthenticationToken;
import io.vanillabp.cockpit.support.security.jwt.JwtMapper;
import io.vanillabp.cockpit.support.security.jwt.JwtRenewalFilter;
import io.vanillabp.cockpit.support.security.jwt.JwtSecurityContextRepository;
import io.vanillabp.cockpit.support.security.jwt.JwtUserDetailsProvider;
import io.vanillabp.cockpit.support.security.jwt.PassiveJwtSecurityFilter;
import io.vanillabp.cockpit.support.security.usercontext.UserDetailsProvider;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.ObjectPostProcessor;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer.FrameOptionsConfig;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.oauth2.client.web.OAuth2LoginAuthenticationFilter;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.util.matcher.OrRequestMatcher;

/**
 * How a person logs in to the cockpit: at the OpenID Connect provider, and after that with the
 * cookie of the cockpit. The library brings no login, so the application writes the chain.
 */
@Configuration
public class GuiSecurityConfiguration {

    // The registration of the provider in application.yaml.
    private static final String PROVIDER_ID = "keycloak";

    @Autowired
    private ApplicationProperties properties;

    /**
     * The chain of the GUI API, of the user interface and of everything no other chain takes.
     * Its bean name is the one the library looks for when it starts.
     */
    @Bean
    @Order(99)
    public SecurityFilterChain guiHttpSecurity(
            final HttpSecurity http,
            final ClientRegistrationRepository providers,
            final JwtSecurityContextRepository loginCookie,
            final JwtMapper<? extends JwtAuthenticationToken> tokenOfLogin) throws Exception {

        return http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(AbstractHttpConfigurer::disable)
            .anonymous(AbstractHttpConfigurer::disable)
            // A workflow module may show a page of its own, a viewer for example, in a frame of the
            // cockpit. The default DENY would replace the header of the module and leave it empty.
            .headers(headers -> headers.frameOptions(FrameOptionsConfig::sameOrigin))
            .authorizeHttpRequests(requests -> requests
                // A later dispatch of a request that was checked already, for example the
                // end of an update stream whose browser tab was closed.
                .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR, DispatcherType.INCLUDE)
                .permitAll()
                .requestMatchers(appInfoRequestMatcher, currentUserRequestMatcher, assetsRequestMatcher,
                    staticRequestMatcher)
                .permitAll()
                // The chain of ActuatorSecurityConfiguration is asked first and takes all of these
                // paths. Should it ever leave one, no user of the cockpit gets it.
                .requestMatchers(pathPattern("/actuator/**"))
                .denyAll()
                .anyRequest()
                .authenticated())
            // The user interface loads data with fetch and import(), and neither follows a
            // redirect to the provider. With a 401 it notices a lost login and sends the whole
            // browser to the login instead.
            .exceptionHandling(exceptions -> exceptions
                .defaultAuthenticationEntryPointFor(
                    new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                    new OrRequestMatcher(pathPattern("/gui/api/**"), workflowModulesProxyRequestMatcher)))
            .oauth2Login(login -> login
                .authorizationEndpoint(endpoint -> endpoint
                    .authorizationRequestResolver(authorizationRequestsWithPkce(providers)))
                .successHandler(new KeepTheIdTokenForTheLogout())
                .withObjectPostProcessor(writeTheLoginTo(loginCookie)))
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessHandler(new LogoutAtTheProvider(properties.getJwt(), providers, PROVIDER_ID)))
            .addFilterAfter(new PassiveJwtSecurityFilter(properties.getJwt(), tokenOfLogin),
                BasicAuthenticationFilter.class)
            .addFilterAfter(new JwtRenewalFilter(properties.getJwt(), tokenOfLogin, updatesRequestMatcher),
                PassiveJwtSecurityFilter.class)
            .build();

    }

    /**
     * The library needs this bean and brings none. It reads the details of the user from the
     * token and needs no directory of its own.
     */
    @Bean
    public UserDetailsProvider userDetailsProvider() {

        return new JwtUserDetailsProvider();

    }

    // Spring Authorization Server asks every client for PKCE. Spring Security adds it on its own
    // only for a client without a secret, and the client of the cockpit has one.
    private static DefaultOAuth2AuthorizationRequestResolver authorizationRequestsWithPkce(
            final ClientRegistrationRepository providers) {

        final var requests = new DefaultOAuth2AuthorizationRequestResolver(
            providers, OAuth2AuthorizationRequestRedirectFilter.DEFAULT_AUTHORIZATION_REQUEST_BASE_URI);
        requests.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
        return requests;

    }

    // The setting login.securityContextRepository(..) has no effect: while Spring Security builds
    // the chain it replaces that repository with the one of the chain, which keeps the login in
    // the HTTP session. Then no cookie is written, and a workflow module gets no user. A post
    // processor runs after the replacement.
    private static ObjectPostProcessor<OAuth2LoginAuthenticationFilter> writeTheLoginTo(
            final JwtSecurityContextRepository loginCookie) {

        return new ObjectPostProcessor<>() {
            @Override
            public <F extends OAuth2LoginAuthenticationFilter> F postProcess(final F filter) {
                filter.setSecurityContextRepository(loginCookie);
                return filter;
            }
        };

    }

}
