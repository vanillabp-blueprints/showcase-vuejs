package com.acme.bank.testdriver.loanapproval;

import java.io.IOException;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.stereotype.Component;

/**
 * The user the driver plays. The module checks who sent a request: it asks the cockpit, with the
 * cookie of the login. So the driver calls the API of the module with the cookie of a user who is
 * logged in at the cockpit, as the form in the browser does. It does not log anybody in.
 *
 * <p>
 * The dev shell passes the cookie of the user who works in it, and a test passes the cookie of
 * the user it logged in at the simulated cockpit. The cookie belongs to the thread of the
 * scenario, and {@link ProcessDriver} removes it when the scenario ends.
 * </p>
 */
@Component
public class ActingAs implements ClientHttpRequestInterceptor {

  private static final ThreadLocal<String> COOKIE = new ThreadLocal<>();

  /**
   * Plays the user with this cookie until {@link #nobody()} is called on this thread.
   *
   * @param cookie The {@code Cookie} header of the user's login, or {@code null} for nobody.
   */
  void use(
      final String cookie) {

    COOKIE.set(cookie);

  }

  /** Plays nobody any more. */
  void nobody() {

    COOKIE.remove();

  }

  @Override
  public ClientHttpResponse intercept(
      final HttpRequest request,
      final byte[] body,
      final ClientHttpRequestExecution execution) throws IOException {

    final var cookie = COOKIE.get();
    if (cookie != null) {
      request
          .getHeaders()
          .set(HttpHeaders.COOKIE, cookie);
    }
    return execution.execute(request, body);

  }

}
