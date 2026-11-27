package com.acme.bank.externalsystems.partneroffer.rest;

import com.acme.bank.externalsystems.partneroffer.PartnerOffer;
import com.acme.bank.externalsystems.partneroffer.api.client.PartnerOfferClient;

/**
 * The partner offer over REST: the port implemented with the generated client.
 */
public class PartnerOfferRestAdapter implements PartnerOffer {

  private final PartnerOfferClient client;

  public PartnerOfferRestAdapter(
      final PartnerOfferClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the partner offer.
   */
  protected PartnerOfferClient client() {

    return client;

  }

}
