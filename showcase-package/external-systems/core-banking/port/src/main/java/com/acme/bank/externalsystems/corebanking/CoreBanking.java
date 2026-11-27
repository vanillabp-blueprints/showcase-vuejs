package com.acme.bank.externalsystems.corebanking;

import java.util.Optional;

/**
 * The core banking, as the workflow modules see it: the customer file, the payout of a loan and the overdraft limit of a current account.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The operations come with
 * the business steps which need them.
 * </p>
 */
public interface CoreBanking {

  /**
   * Reads a customer from the customer file.
   *
   * @param customerNumber The number of the customer, for example {@code C-100001}.
   * @return The customer, or empty if the customer file has nobody with this number.
   */
  Optional<Customer> customer(
      String customerNumber);

}
