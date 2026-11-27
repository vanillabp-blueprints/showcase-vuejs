package com.acme.bank.testdriver.loanapproval;

import java.time.Duration;

import org.awaitility.core.ConditionTimeoutException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.testdriver.loanapproval.config.ProcessDriverProperties;

import static org.awaitility.Awaitility.await;

/**
 * Finds the user task "Call customer" which waits for the advisor. The BPMS opens it a moment
 * after the loan request was made, so the driver asks the API of the module until the task is
 * there.
 */
@Component
public class OpenCall {

  @Autowired
  private LoanApprovalApi loanApproval;

  @Autowired
  private ProcessDriverProperties properties;

  /**
   * Waits for the open task of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the user task.
   * @throws ProcessStateNotReachedException If no task opens within the timeout of the driver.
   */
  String awaitTaskOf(
      final String loanRequestNumber) {

    try {
      return await()
          .atMost(properties.getTimeout())
          .pollInterval(Duration.ofMillis(200))
          // The cookie of the user the driver plays belongs to this thread, see ActingAs.
          .pollInSameThread()
          .ignoreExceptionsMatching(HttpClientErrorException.NotFound.class::isInstance)
          .until(() -> loanApproval
              .openCallCustomer(loanRequestNumber)
              .taskId(), taskId -> taskId != null);
    } catch (ConditionTimeoutException e) {
      throw new ProcessStateNotReachedException(
          ProcessState.LOAN_REQUESTED,
          "The loan request " + loanRequestNumber + " has no user task 'Call customer' after " + properties.getTimeout());
    }

  }

}
