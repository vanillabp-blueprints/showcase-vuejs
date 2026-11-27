package com.acme.bank.loanapproval;

/**
 * The groups of requirement section 3 which this module checks or reports. The groups come from
 * the identity provider of the cockpit, and the cockpit passes them on.
 */
final class Groups {

  /** Advisors request loans and overdrafts, call customers and register missing documents. */
  static final String ADVISORS = "ADVISORS";

  /** The back office checks documents and signed contracts. */
  static final String BACK_OFFICE = "BACK_OFFICE";

  private Groups() {
  }

}
