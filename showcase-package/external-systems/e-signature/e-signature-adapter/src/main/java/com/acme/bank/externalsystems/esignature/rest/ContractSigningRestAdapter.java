package com.acme.bank.externalsystems.esignature.rest;

import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.api.client.ContractSigningClient;

/**
 * The e-signature over REST: the port implemented with the generated client.
 */
public class ContractSigningRestAdapter implements ContractSigning {

  private final ContractSigningClient client;

  public ContractSigningRestAdapter(
      final ContractSigningClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the e-signature.
   */
  protected ContractSigningClient client() {

    return client;

  }

}
