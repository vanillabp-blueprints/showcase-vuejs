package com.acme.bank.externalsystems.esignature.rest.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.api.client.ContractSigningClient;
import com.acme.bank.externalsystems.esignature.rest.ContractSigningRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link ContractSigning} bean and does nothing else. The client comes from
 * {@code e-signature-api-client}, which builds it from the keys below {@code e-signature.client}.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class ContractSigningRestAdapterAutoConfiguration {

  /**
   * The e-signature, over REST.
   *
   * @param client The generated client of the e-signature.
   * @return The adapter.
   */
  @Bean
  public ContractSigning contractSigning(
      final ContractSigningClient client) {

    return new ContractSigningRestAdapter(client);

  }

}
