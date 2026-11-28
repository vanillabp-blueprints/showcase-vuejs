package com.acme.bank.loanmaintenance;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanmaintenance.model.Aggregate;

import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowStartedByBpms;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do, and
 * the cockpit adapter asks what the Business Cockpit shows about the case.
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
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "portfolio_review"))
public class WorkflowTaskHandler {

  /** The BPMN id of the timer start event "Review is due". The BPMS fires it, nobody calls it. */
  public static final String REVIEW_IS_DUE = "Start_ReviewIsDue";

  /** The groups whose members see a portfolio review in the case list. */
  static final List<String> GROUPS_WHO_SEE_A_REVIEW = List.of(Groups.RISK_MANAGERS, Groups.RISK_TEAM);

  /** The key of the kind in the details of a case. A column of the case list reads it. */
  public static final String KIND = "kind";

  /** The key of the number of selected loans in the details of a case. */
  public static final String LOANS = "loans";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  @Autowired
  private Service portfolioReviews;

  /**
   * The timer start event "Review is due" fired. The method builds the aggregate of a scheduled
   * review, and VanillaBP saves it before the process goes on. The message start event "Portfolio
   * review requested" has no method: the application starts it through {@link Workflow}.
   *
   * @return The new review.
   */
  @WorkflowStartedByBpms(id = REVIEW_IS_DUE)
  public Aggregate reviewIsDue() {

    return portfolioReviews.scheduled();

  }

  /**
   * The process reached "Select loans for review".
   *
   * @param review The review.
   */
  @WorkflowTask
  public void selectLoans(
      final Aggregate review) {

    portfolioReviews.selectLoans(review);

  }

  /**
   * Says what the Business Cockpit shows about a portfolio review. The cockpit adapter calls it for
   * every report: when the case starts, changes and ends. The method only reads the aggregate.
   *
   * @param review  The review.
   * @param details What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final Aggregate review,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(review.getRequestedBy());
    details.setTitle(PortfolioReviewTitle.of(review));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_REVIEW);

    final var columns = new HashMap<String, Object>();
    columns.put(KIND, Map.of(
        "en", review.getKind().english(),
        "de", review.getKind().german()));
    columns.put(LOANS, review.getLoansSelected());
    columns.put(STATUS, Map.of(
        "en", review.getStatus().english(),
        "de", review.getStatus().german()));
    details.setDetails(columns);

    return details;

  }

}
