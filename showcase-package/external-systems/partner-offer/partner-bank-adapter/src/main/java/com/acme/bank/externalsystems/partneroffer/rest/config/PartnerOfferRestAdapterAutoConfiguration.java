package com.acme.bank.externalsystems.partneroffer.rest.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.partneroffer.PartnerOffer;
import com.acme.bank.externalsystems.partneroffer.api.client.PartnerOfferClient;
import com.acme.bank.externalsystems.partneroffer.rest.PartnerOfferRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link PartnerOffer} bean and does nothing else. The client comes from
 * {@code partner-bank-api-client}, which builds it from the keys below {@code partner-bank.client}.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class PartnerOfferRestAdapterAutoConfiguration {

  /**
   * The partner offer, over REST.
   *
   * @param client The generated client of the partner offer.
   * @return The adapter.
   */
  @Bean
  public PartnerOffer partnerOffer(
      final PartnerOfferClient client) {

    return new PartnerOfferRestAdapter(client);

  }

}
