package com.acme.bank.externalsystems.partneroffer;

/**
 * The partner offer, as the workflow modules see it: the share of a very large loan which a partner bank offers, which it answers later.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The operations come with
 * the business steps which need them.
 * </p>
 */
public interface PartnerOffer {
}
