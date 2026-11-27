package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.config.LoanApprovalAutoConfiguration;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRequestCounter;
import com.acme.bank.loanapproval.model.LoanRequestCounters;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the module. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches the module through {@link WorkflowTaskHandler}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class Service {

  @Autowired
  private CoreBanking coreBanking;

  @Autowired
  private LoanRequestCounters counters;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private Clock clock;

  @Autowired
  private Workflow workflow;

  /**
   * The id of this workflow module, as the cockpit knows it.
   *
   * @return The id.
   */
  public String moduleId() {

    return LoanApprovalAutoConfiguration.WORKFLOW_MODULE_ID;

  }

  /**
   * Looks a customer up, so the form can show the name before the advisor presses the button.
   *
   * @param customerNumber The number the advisor typed.
   * @return The customer, or empty if core banking has nobody with this number.
   */
  @Transactional(readOnly = true)
  public Optional<Customer> customer(
      final String customerNumber) {

    return coreBanking.customer(customerNumber);

  }

  /**
   * An advisor requests a loan for a customer. The bank reads the customer, gives the request
   * its number, promises an answer and starts the process at "Loan requested".
   *
   * @param form What the advisor typed.
   * @return The number of the new loan request.
   * @throws LoanRequestRefusedException If a value is wrong. Nothing is created then.
   */
  public String request(
      final LoanRequestForm form) {

    final var problems = new ArrayList<>(LoanRequestRules.problemsOf(form));
    // Core banking is asked only for a number which has the right format.
    final var numberIsWellFormed = problems
        .stream()
        .noneMatch(problem -> LoanRequestRules.CUSTOMER_NUMBER.equals(problem.field()));
    final var customer = numberIsWellFormed
        ? coreBanking.customer(form.customerNumber())
        : Optional.<Customer>empty();
    if (numberIsWellFormed && customer.isEmpty()) {
      problems.add(new Problem(LoanRequestRules.CUSTOMER_NUMBER, "UNKNOWN"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final var requestedAt = OffsetDateTime.now(clock);
    final var loanRequest = Aggregate
        .builder()
        .loanRequestNumber(nextLoanRequestNumber(requestedAt.getYear()))
        .status(LoanRequestStatus.REQUESTED)
        .requestedBy(form.requestedBy())
        .requestedAt(requestedAt)
        .promisedAnswerDate(requestedAt
            .plus(properties.promisedAnswer())
            .toLocalDate())
        .amount(form.amount())
        .termMonths(form.termMonths())
        .purpose(form.purpose())
        .documents(new ArrayList<>(form.documents()))
        .build();
    takeOver(customer.get(), loanRequest);

    workflow.loanRequested(loanRequest);

    log.info("Loan request '{}' of customer '{}' was taken from '{}'",
        loanRequest.getLoanRequestNumber(),
        loanRequest.getCustomerNumber(),
        loanRequest.getRequestedBy());

    return loanRequest.getLoanRequestNumber();

  }

  private void takeOver(
      final Customer customer,
      final Aggregate loanRequest) {

    loanRequest.setCustomerNumber(customer.customerNumber());
    loanRequest.setCustomerFirstName(customer.firstName());
    loanRequest.setCustomerLastName(customer.lastName());
    loanRequest.setCustomerDateOfBirth(customer.dateOfBirth());
    loanRequest.setCustomerStreet(customer.address().street());
    loanRequest.setCustomerPostalCode(customer.address().postalCode());
    loanRequest.setCustomerCity(customer.address().city());
    loanRequest.setCustomerCountry(customer.address().country());
    loanRequest.setCustomerPhone(customer.phone());
    loanRequest.setCustomerEmail(customer.email());
    loanRequest.setCustomerPreferredLanguage(customer.preferredLanguage());
    loanRequest.setCustomerCurrentAccount(customer.currentAccounts().getFirst());
    // The advisor of the customer is the advisor of the case. This may be another person than
    // the one who requested the loan.
    loanRequest.setAdvisor(customer.advisor());

  }

  /**
   * The next number of a loan request, for example {@code LR-2026-000123}. The counter of the
   * year is locked until the end of the transaction, so two requests never get the same number.
   */
  private String nextLoanRequestNumber(
      final int year) {

    final var counter = counters
        .lockedFor(year)
        .orElseGet(() -> new LoanRequestCounter(year, 0));
    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("LR-%d-%06d", year, counter.getTaken());

  }

}
