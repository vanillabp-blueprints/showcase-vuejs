package com.acme.bank.externalsystems.corebanking.rest;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.api.client.CoreBankingClient;

/**
 * The core banking over REST: the port implemented with the generated client.
 */
public class CoreBankingRestAdapter implements CoreBanking {

  private final CoreBankingClient client;

  public CoreBankingRestAdapter(
      final CoreBankingClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the core banking.
   */
  protected CoreBankingClient client() {

    return client;

  }

}
