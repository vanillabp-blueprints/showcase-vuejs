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
 * The documents are with the back office: the driver brings a loan request to the confirmed call
 * and waits until every document has its task "Check document". It asks as the user it plays, who
 * has to see loan requests in the cockpit, an advisor for example.
 */
@Component
public class DocumentsBeingCheckedStep implements Step {

  @Autowired
  private CallCustomerConfirmedStep callCustomerConfirmed;

  @Autowired
  private LoanApprovalApi loanApproval;

  @Autowired
  private ProcessDriverProperties properties;

  @Override
  public void run(
      final Scenario scenario) {

    callCustomerConfirmed.run(scenario);

    final var documents = LoanRequestedStep.DOCUMENTS.size();
    try {
      final var open = await()
          .atMost(properties.getTimeout())
          .pollInterval(Duration.ofMillis(200))
          // The cookie of the user the driver plays belongs to this thread, see ActingAs.
          .pollInSameThread()
          .ignoreExceptionsMatching(HttpClientErrorException.NotFound.class::isInstance)
          .until(() -> loanApproval.openCheckDocuments(scenario.getCaseId()), tasks -> tasks.size() == documents);
      scenario.setUserTaskId(open
          .getFirst()
          .taskId());
    } catch (ConditionTimeoutException e) {
      throw new ProcessStateNotReachedException(
          ProcessState.DOCUMENTS_BEING_CHECKED,
          "The loan request " + scenario.getCaseId() + " has not got " + documents + " tasks 'Check document' after "
              + properties.getTimeout());
    }

  }

}
