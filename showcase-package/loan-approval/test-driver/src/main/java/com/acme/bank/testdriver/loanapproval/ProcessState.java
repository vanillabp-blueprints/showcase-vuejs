package com.acme.bank.testdriver.loanapproval;

/**
 * The points of the process of the module a scenario can reach. Each state names the step which
 * finishes it. The steps come with the business slices which need them.
 */
public enum ProcessState {

  /** The module is up and answers through its API. Nothing waits for a person. */
  MODULE_READY(ModuleAnswersStep.class),

  /** An advisor requested a loan. The case has the status Requested and the advisor has to call. */
  LOAN_REQUESTED(LoanRequestedStep.class),

  /** The advisor called the customer, who agrees to the credit check. The documents go to the back office. */
  CALL_CUSTOMER_CONFIRMED(CallCustomerConfirmedStep.class),

  /**
   * The back office has one task "Check document" per document, all open at the same time. The
   * open user task of the state is one of them.
   */
  DOCUMENTS_BEING_CHECKED(DocumentsBeingCheckedStep.class);

  private final Class<? extends Step> finishedBy;

  ProcessState(
      final Class<? extends Step> finishedBy) {

    this.finishedBy = finishedBy;

  }

  /**
   * The step which finishes this state.
   *
   * @return The class of the step.
   */
  public Class<? extends Step> finishedBy() {

    return finishedBy;

  }

}
