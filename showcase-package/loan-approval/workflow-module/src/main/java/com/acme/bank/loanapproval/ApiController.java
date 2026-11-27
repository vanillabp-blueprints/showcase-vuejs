package com.acme.bank.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.loanapproval.api.server.LoanApprovalApi;
import com.acme.bank.loanapproval.api.server.model.ModuleStatus;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-approval.yaml}.
 */
@RestController
public class ApiController implements LoanApprovalApi {

  @Autowired
  private Service loanApproval;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanApproval.moduleId());

  }

}
