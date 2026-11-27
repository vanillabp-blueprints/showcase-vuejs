package com.acme.bank.externalsystems.correspondence.rest;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.api.client.CorrespondenceClient;

/**
 * The correspondence over REST: the port implemented with the generated client.
 */
public class CorrespondenceRestAdapter implements Correspondence {

  private final CorrespondenceClient client;

  public CorrespondenceRestAdapter(
      final CorrespondenceClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the correspondence.
   */
  protected CorrespondenceClient client() {

    return client;

  }

}
