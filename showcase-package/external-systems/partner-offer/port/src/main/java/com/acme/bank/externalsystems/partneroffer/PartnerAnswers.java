package com.acme.bank.externalsystems.partneroffer;

/**
 * What the bank does when a partner bank answers. The workflow module implements it, the adapter
 * calls it. So the module never sees how the answer arrived.
 */
public interface PartnerAnswers {

  /**
   * Takes an answer. An answer which comes twice changes nothing the second time.
   *
   * @param answer What the partner bank answered.
   * @throws UnknownOfferRequestException If no request of the bank waits for the answer.
   */
  void take(
      PartnerAnswer answer) throws UnknownOfferRequestException;

}
