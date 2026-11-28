package com.acme.bank.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.model.Aggregate;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessService;

/**
 * Outgoing half of the contact with the BPMS: the application tells the process what happened.
 * The only class which holds the {@code ProcessService}.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class Workflow {

  /** The message which starts a requested review. The start event of the model has this name. */
  static final String PORTFOLIO_REVIEW_REQUESTED = "Portfolio review requested";

  @Autowired
  private ProcessService<Aggregate> bpms;

  @Autowired
  private BusinessCockpitService<Aggregate> businessCockpit;

  /**
   * A risk manager asked for a review. VanillaBP saves the aggregate and starts the process by its
   * message start event in the same transaction, so a review without its aggregate cannot happen.
   *
   * @param review The new review.
   */
  void requested(
      final Aggregate review) {

    bpms.startWorkflowByMessage(review, PORTFOLIO_REVIEW_REQUESTED);

  }

  /**
   * The case changed without the process doing anything the cockpit notices. The cockpit reports a
   * case when it starts and when it ends. Whatever changes in between has to be told, or the case
   * list keeps the old values.
   *
   * @param review The review.
   */
  void caseChanged(
      final Aggregate review) {

    businessCockpit.aggregateChanged(review);

  }

}
