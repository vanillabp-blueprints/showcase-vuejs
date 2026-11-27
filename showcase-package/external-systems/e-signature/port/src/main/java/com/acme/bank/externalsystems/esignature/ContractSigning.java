package com.acme.bank.externalsystems.esignature;

/**
 * The e-signature, as the workflow modules see it: the contract the customer signs, which the e-signature service reports later.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The operations come with
 * the business steps which need them.
 * </p>
 */
public interface ContractSigning {
}
