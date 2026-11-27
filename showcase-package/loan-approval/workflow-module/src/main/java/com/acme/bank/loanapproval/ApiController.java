package com.acme.bank.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.loanapproval.api.server.LoanApprovalApi;
import com.acme.bank.loanapproval.api.server.model.CustomerName;
import com.acme.bank.loanapproval.api.server.model.LoanRequest;
import com.acme.bank.loanapproval.api.server.model.ModuleStatus;
import com.acme.bank.loanapproval.api.server.model.Problem;
import com.acme.bank.loanapproval.api.server.model.Refusal;
import com.acme.bank.loanapproval.api.server.model.RequestedLoan;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.DocumentType;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-approval.yaml}.
 *
 * <p>
 * The paths start with {@code /loan-approval}, the path of the module. The cockpit serves the
 * module below {@code /wm/loan-approval} and forwards what a form asks for to this path.
 * </p>
 */
@RestController
public class ApiController implements LoanApprovalApi {

  @Autowired
  private Service loanApproval;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanApproval.moduleId());

  }

  @Override
  public CustomerName customerOf(
      final String customerNumber) {

    return loanApproval
        .customer(customerNumber)
        .map(customer -> new CustomerName(customer.customerNumber(), customer.name()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "There is no customer with this number."));

  }

  @Override
  @ResponseStatus(HttpStatus.CREATED)
  public RequestedLoan requestLoan(
      final LoanRequest loanRequest) {

    final var form = new LoanRequestForm(
        loanRequest.requestedBy(),
        loanRequest.customerNumber(),
        loanRequest.amount(),
        loanRequest.termMonths(),
        loanRequest.purpose(),
        loanRequest
            .documents()
            .stream()
            .map(ApiController::documentOf)
            .toList());

    return new RequestedLoan(loanApproval.request(form));

  }

  private static DocumentHandedIn documentOf(
      final com.acme.bank.loanapproval.api.server.model.DocumentHandedIn document) {

    return new DocumentHandedIn(
        document.documentType() == null
            ? null
            : DocumentType.valueOf(document.documentType().name()),
        document.archiveReference());

  }

  /**
   * A wrong value is answered with 400 and the list of the wrong fields. The handler belongs to
   * this controller only, so the other module of the application keeps its own way of answering.
   *
   * @param refused What was wrong.
   * @return The wrong fields.
   */
  @ExceptionHandler(LoanRequestRefusedException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public Refusal refused(
      final LoanRequestRefusedException refused) {

    return new Refusal(refused
        .getProblems()
        .stream()
        .map(problem -> new Problem(problem.field(), problem.code()))
        .toList());

  }

}
