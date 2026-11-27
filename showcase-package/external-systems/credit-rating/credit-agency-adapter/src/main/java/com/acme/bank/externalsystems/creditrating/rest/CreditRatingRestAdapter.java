package com.acme.bank.externalsystems.creditrating.rest;

import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.api.client.CreditRatingClient;

/**
 * The credit rating over REST: the port implemented with the generated client.
 */
public class CreditRatingRestAdapter implements CreditRating {

  private final CreditRatingClient client;

  public CreditRatingRestAdapter(
      final CreditRatingClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the credit rating.
   */
  protected CreditRatingClient client() {

    return client;

  }

}
