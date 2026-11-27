package com.acme.bank.loanapproval.model.usertask;

/**
 * The form of the user task "Call customer".
 *
 * @param attempts            How often the advisor called without reaching the customer.
 * @param creditCheckConsent  Whether the customer agrees to the credit check. The checkbox of the
 *                            form, saved as a draft until the advisor completes the task.
 */
public record CallCustomerTaskData(
    int attempts,
    boolean creditCheckConsent) implements TaskData {

  /**
   * What the form holds when the task opens: nobody called yet and nobody agreed.
   *
   * @return The empty form.
   */
  public static CallCustomerTaskData empty() {

    return new CallCustomerTaskData(0, false);

  }

  /**
   * The form with another state of the checkbox.
   *
   * @param agrees Whether the customer agrees to the credit check.
   * @return The same form with the checkbox set.
   */
  public CallCustomerTaskData consentGiven(
      final boolean agrees) {

    return new CallCustomerTaskData(attempts, agrees);

  }

}
