package com.acme.bank.loanmaintenance;

import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.config.LoanMaintenanceAutoConfiguration;

/**
 * The business code of the module. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches the module through {@link WorkflowTaskHandler}.
 */
@org.springframework.stereotype.Service
@Transactional
public class Service {

  /**
   * The id of this workflow module, as the cockpit knows it.
   *
   * @return The id.
   */
  public String moduleId() {

    return LoanMaintenanceAutoConfiguration.WORKFLOW_MODULE_ID;

  }

}
