package com.acme.bank.externalsystems.creditrating.rest.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.api.client.CreditRatingClient;
import com.acme.bank.externalsystems.creditrating.rest.CreditRatingRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link CreditRating} bean and does nothing else. The client comes from
 * {@code credit-agency-api-client}, which builds it from the keys below {@code credit-agency.client}.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class CreditRatingRestAdapterAutoConfiguration {

  /**
   * The credit rating, over REST.
   *
   * @param client The generated client of the credit rating.
   * @return The adapter.
   */
  @Bean
  public CreditRating creditRating(
      final CreditRatingClient client) {

    return new CreditRatingRestAdapter(client);

  }

}
