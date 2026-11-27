package com.acme.bank.testdriver.loanapproval;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;

/**
 * An advisor requested a loan: alice asks for 25,000.00 EUR over 60 months for the customer
 * {@code C-100001} and the customer handed in all documents the loan needs. She does what the form of the button does, she calls the API of the module.
 * The user task "Call customer" is the one thing which waits for a person then.
 */
@Component
public class LoanRequestedStep implements Step {

  /** The documents the customer handed in: every document type the amount of 25,000.00 EUR needs. */
  static final List<DocumentHandedIn> DOCUMENTS = List.of(
      new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"),
      new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-1002"),
      new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "ARC-1003"));

  @Autowired
  private LoanApprovalApi loanApproval;

  @Autowired
  private OpenCall openCall;

  @Override
  public void run(
      final Scenario scenario) {

    final var requested = loanApproval.requestLoan(new LoanRequest(
        "alice",
        "C-100001",
        new BigDecimal("25000.00"),
        60,
        "A new kitchen",
        DOCUMENTS));

    scenario.setCaseId(requested.loanRequestNumber());
    scenario.setUserTaskId(openCall.awaitTaskOf(requested.loanRequestNumber()));

  }

}
