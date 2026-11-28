package com.acme.bank.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.loanmaintenance.api.server.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.server.model.ModuleStatus;
import com.acme.bank.loanmaintenance.api.server.model.Problem;
import com.acme.bank.loanmaintenance.api.server.model.Refusal;
import com.acme.bank.loanmaintenance.api.server.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.api.server.model.StartedPortfolioReview;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException;
import com.acme.bank.loanmaintenance.review.ReviewRequestRules;
import com.acme.bank.loanmaintenance.review.ReviewStillRunningException;

import java.util.List;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-maintenance.yaml}.
 *
 * <p>
 * Who may call is decided here, with the user the cockpit says is logged in ({@link Cockpit}):
 * only risk managers start a portfolio review. Everybody else gets 403. The button in the header
 * is for risk managers only as well, but that decides what a user sees. This check decides what a
 * user may do, because anybody can call an endpoint with a tool.
 * </p>
 */
@RestController
public class ApiController implements LoanMaintenanceApi {

  @Autowired
  private Service loanMaintenance;

  @Autowired
  private Cockpit cockpit;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanMaintenance.moduleId());

  }

  @Override
  @ResponseStatus(HttpStatus.CREATED)
  public StartedPortfolioReview startPortfolioReview(
      final StartPortfolioReviewInput startPortfolioReviewInput) {

    // The risk manager is the user the cockpit says is logged in. What the dialog says is not trusted.
    final var riskManager = cockpit.requireMemberOf(Groups.RISK_MANAGERS);

    return new StartedPortfolioReview(loanMaintenance.request(startPortfolioReviewInput.reason(), riskManager.id()));

  }

  /**
   * The reason is missing or too long. The answer names the wrong field.
   *
   * @param refused The refusal of the service.
   * @return The wrong fields.
   */
  @ExceptionHandler(ReviewRefusedException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public Refusal refused(
      final ReviewRefusedException refused) {

    return new Refusal(refused
        .getProblems()
        .stream()
        .map(problem -> new Problem(problem.field(), problem.code()))
        .toList());

  }

  /**
   * A requested review runs. The answer is 409 with the code the dialog turns into its message.
   *
   * @return The one problem, which is not a field of the dialog.
   */
  @ExceptionHandler(ReviewStillRunningException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public Refusal stillRunning() {

    return new Refusal(List.of(new Problem(ReviewRequestRules.REVIEW, "STILL_RUNNING")));

  }

}
