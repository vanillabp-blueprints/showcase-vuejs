package com.acme.bank.loanapproval.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The durations of the business rules. The bank changes them from time to time, and a demo or a
 * test runs them in seconds, so none of them is written into the code. A loan request which has
 * started keeps the value it started with.
 *
 * @param promisedAnswer     How long after the request the bank promises an answer. The unit is a day.
 * @param callCustomerWithin How long after the request the advisor has to call the customer. The
 *                           unit is a day.
 * @param checkDocumentWithin How long after the task opened a clerk has to check a document. The
 *                           unit is a day.
 */
@ConfigurationProperties("loan-approval")
public record LoanApprovalProperties(
    Duration promisedAnswer,
    Duration callCustomerWithin,
    Duration checkDocumentWithin) {

  public LoanApprovalProperties {

    if (promisedAnswer == null) {
      promisedAnswer = Duration.ofDays(5);
    }
    if (callCustomerWithin == null) {
      callCustomerWithin = Duration.ofDays(1);
    }
    if (checkDocumentWithin == null) {
      checkDocumentWithin = Duration.ofDays(2);
    }

  }

}
