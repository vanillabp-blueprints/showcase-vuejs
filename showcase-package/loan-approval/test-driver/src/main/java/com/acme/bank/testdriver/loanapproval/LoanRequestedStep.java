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
 * {@code C-100001}. She does what the form of the button does, she calls the API of the module.
 */
@Component
public class LoanRequestedStep implements Step {

  @Autowired
  private LoanApprovalApi loanApproval;

  @Override
  public void run(
      final Scenario scenario) {

    final var requested = loanApproval.requestLoan(new LoanRequest(
        "alice",
        "C-100001",
        new BigDecimal("25000.00"),
        60,
        "A new kitchen",
        List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))));

    scenario.setCaseId(requested.loanRequestNumber());

  }

}
