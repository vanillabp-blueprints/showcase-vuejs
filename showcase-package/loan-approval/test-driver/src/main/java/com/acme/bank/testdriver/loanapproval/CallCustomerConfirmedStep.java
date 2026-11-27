package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;

/**
 * The advisor called the customer and the customer agrees to the credit check: the driver
 * requests the loan and then does what the form does with the button "Customer confirmed".
 */
@Component
public class CallCustomerConfirmedStep implements Step {

  @Autowired
  private LoanRequestedStep loanRequested;

  @Autowired
  private LoanApprovalApi loanApproval;

  @Override
  public void run(
      final Scenario scenario) {

    loanRequested.run(scenario);

    loanApproval.completeCallCustomer(scenario.getCaseId(), scenario.getUserTaskId(), new CallCustomerInput(true));

    // Nothing waits for a person any more.
    scenario.setUserTaskId(null);

  }

}
