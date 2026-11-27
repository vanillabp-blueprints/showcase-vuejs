package com.acme.bank.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.loanmaintenance.api.server.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.server.model.ModuleStatus;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-maintenance.yaml}.
 */
@RestController
public class ApiController implements LoanMaintenanceApi {

  @Autowired
  private Service loanApproval;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanApproval.moduleId());

  }

}
