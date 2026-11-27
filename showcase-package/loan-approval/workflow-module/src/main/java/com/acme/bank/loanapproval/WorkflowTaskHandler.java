package com.acme.bank.loanapproval;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.model.Aggregate;

import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do, and
 * the cockpit adapter asks what the Business Cockpit shows about a case.
 *
 * <p>
 * There is no {@code @Transactional} here. VanillaBP loads the aggregate, runs the method and
 * saves the aggregate in one transaction it owns.
 * </p>
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-task">Wire up a task</a>
 * @see <a href=
 *      "https://github.com/vanillabp/business-cockpit/wiki/Reporting-workflows-and-user-tasks">Reporting
 *      workflows and user tasks</a>
 */
@Component
@WorkflowService(
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "loan_approval"))
public class WorkflowTaskHandler {

  /** The groups whose members see a loan request in the case list. */
  static final List<String> GROUPS_WHO_SEE_A_LOAN_REQUEST =
      List.of("ADVISORS", "TEAM_LEADS", "BACK_OFFICE", "RISK_TEAM", "APPROVERS");

  /** The key of the customer's name in the details of a case. A column of the case list reads it. */
  public static final String CUSTOMER = "customer";

  /** The key of the amount in the details of a case. */
  public static final String AMOUNT = "amount";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  /** The key of the advisor in the details of a case. */
  public static final String ADVISOR = "advisor";

  /**
   * The user task "Call customer" opens. The advisor works on it in the cockpit. The form and the
   * rules of the task are not part of the process yet, so nothing happens here.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void callCustomer(
      final Aggregate loanRequest) {
  }

  /**
   * Says what the Business Cockpit shows about a case. The cockpit adapter calls it for every
   * report of a loan request: when it starts, when it changes and when it ends. The method only
   * reads the aggregate. The cockpit never gets the aggregate itself, only what this method hands
   * over.
   *
   * @param loanRequest The loan request.
   * @param details     What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final Aggregate loanRequest,
      final PrefilledWorkflowDetails details) {

    details.setTitle(CaseTitle.of(loanRequest));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_LOAN_REQUEST);

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, loanRequest.customerName());
    columns.put(AMOUNT, CaseTitle.amountPerLanguage(loanRequest.getAmount()));
    columns.put(STATUS, Map.of(
        "en", loanRequest.getStatus().english(),
        "de", loanRequest.getStatus().german()));
    columns.put(ADVISOR, loanRequest.getAdvisor());
    details.setDetails(columns);

    return details;

  }

}
