package com.acme.bank.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.model.Aggregate;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessService;

/**
 * Outgoing half of the contact with the BPMS: the application tells the process what happened.
 * The only class which holds the {@code ProcessService}. The business steps add their methods
 * here. It also tells the Business Cockpit when the case changed without the process doing
 * anything the cockpit notices, for example a new status.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class Workflow {

  @Autowired
  private ProcessService<Aggregate> bpms;

  @Autowired
  private BusinessCockpitService<Aggregate> businessCockpit;

  /**
   * A loan was requested. VanillaBP saves the aggregate and starts the process in the same
   * transaction, so a case without its aggregate cannot happen.
   *
   * @param loanRequest The new loan request.
   */
  public void loanRequested(
      final Aggregate loanRequest) {

    bpms.startWorkflow(loanRequest);

  }

  /**
   * The advisor confirmed the call, so the user task "Call customer" is completed and the
   * process goes on. The aggregate already holds the result of the task.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task.
   */
  public void completeUserTask(
      final Aggregate loanRequest,
      final String taskId) {

    bpms.completeUserTask(loanRequest, taskId);

  }

  /**
   * The case changed, for example its status. The cockpit reports a case when it starts and when
   * it ends. Whatever changes in between has to be told, or the case list keeps the old status.
   * The report is sent after the transaction has been committed.
   *
   * @param loanRequest The loan request.
   */
  public void caseChanged(
      final Aggregate loanRequest) {

    businessCockpit.aggregateChanged(loanRequest);

  }

}
