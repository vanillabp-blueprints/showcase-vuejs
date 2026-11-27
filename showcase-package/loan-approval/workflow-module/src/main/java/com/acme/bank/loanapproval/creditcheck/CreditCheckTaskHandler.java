package com.acme.bank.loanapproval.creditcheck;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.Groups;

import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.WorkflowEnded;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact of the credit check with the BPMS: the process tells the
 * application what to do, and the cockpit adapter asks what the Business Cockpit shows about the
 * case.
 *
 * <p>
 * There is no {@code @Transactional} here. VanillaBP loads the aggregate, runs the method and
 * saves the aggregate in one transaction it owns.
 * </p>
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-task">Wire up a task</a>
 */
@Component
@WorkflowService(
    workflowAggregateClass = CreditCheck.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "credit_check"))
public class CreditCheckTaskHandler {

  /** The groups whose members see a credit check in the case list. */
  private static final List<String> GROUPS_WHO_SEE_A_CREDIT_CHECK = List.of(Groups.RISK_TEAM, Groups.RISK_MANAGERS);

  /** The key of the customer's name in the details of a case. A column of the case list reads it. */
  public static final String CUSTOMER = "customer";

  /** The key of the case which asked in the details of a case. */
  public static final String ASKED_FOR = "askedFor";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  /** The key of the score in the details of a case. */
  public static final String SCORE = "score";

  @Autowired
  private CreditCheckService creditChecks;

  /**
   * The process reached "Ask credit agency".
   *
   * @param creditCheck The credit check.
   */
  @WorkflowTask
  public void askCreditAgency(
      final CreditCheck creditCheck) {

    creditChecks.askCreditAgency(creditCheck);

  }

  /**
   * The process reached "Report result".
   *
   * @param creditCheck The credit check.
   */
  @WorkflowTask
  public void reportResult(
      final CreditCheck creditCheck) {

    creditChecks.reportResult(creditCheck);

  }

  /**
   * The process ended. The notification has nothing in front of it in the model: the end of the
   * case is not work, so no task is there only to learn about it.
   *
   * @param creditCheck The credit check.
   */
  @WorkflowEnded
  public void ended(
      final CreditCheck creditCheck) {

    creditChecks.ended(creditCheck);

  }

  /**
   * Says what the Business Cockpit shows about a credit check. The cockpit adapter calls it for
   * every report: when the case starts, changes and ends. The method only reads the aggregate.
   *
   * @param creditCheck The credit check.
   * @param details     What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final CreditCheck creditCheck,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(creditCheck.getLastActionBy());
    details.setTitle(CreditCheckTitle.of(creditCheck));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_CREDIT_CHECK);

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, creditCheck.customerName());
    columns.put(ASKED_FOR, creditCheck.getAskingCaseNumber());
    columns.put(STATUS, Map.of(
        "en", creditCheck.getStatus().english(),
        "de", creditCheck.getStatus().german()));
    if (creditCheck.getScore() != null) {
      columns.put(SCORE, creditCheck.getScore());
    }
    details.setDetails(columns);

    return details;

  }

}
