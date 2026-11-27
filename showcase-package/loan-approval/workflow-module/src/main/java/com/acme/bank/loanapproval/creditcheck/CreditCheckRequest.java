package com.acme.bank.loanapproval.creditcheck;

import com.acme.bank.externalsystems.creditrating.Inquiry.Person;

/**
 * What a case hands over when it asks for a credit check: who asks, for which case, and about
 * whom. The credit check knows nothing else about the case.
 *
 * @param askedBy          The kind of case which asks.
 * @param askingCaseNumber The number of the case which asks.
 * @param customer         The customer the score is about.
 * @param requestedBy      The user who caused the request, or {@code system}.
 */
public record CreditCheckRequest(
    Asker askedBy,
    String askingCaseNumber,
    Person customer,
    String requestedBy) {
}
