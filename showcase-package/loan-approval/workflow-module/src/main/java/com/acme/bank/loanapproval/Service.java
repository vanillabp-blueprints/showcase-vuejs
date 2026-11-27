package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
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
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;
import com.acme.bank.loanapproval.model.AggregateRepository;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;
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

  @Autowired
  private AggregateRepository loanRequests;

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
        .lastActionBy(form.requestedBy())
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

  /**
   * The process opened the user task "Call customer". It becomes a row of its own next to the
   * loan request, with an empty form.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task just created.
   */
  public void callCustomerOpened(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest.addTask(Task.opened(taskId, CallCustomerTaskData.empty()));

    log.info("Loan request '{}' waits for '{}' to call the customer", loanRequest.getLoanRequestNumber(),
        loanRequest.getAdvisor());

  }

  /**
   * The process took a user task away before somebody completed it.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task which was canceled.
   */
  public void taskCanceled(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest
        .getTask(taskId)
        .ifPresent(Task::cancel);

  }

  /**
   * The id of the open user task "Call customer" of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the loan request has no open call.
   */
  @Transactional(readOnly = true)
  public String openCallCustomerTask(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(CallCustomerTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "callCustomer"));

  }

  /**
   * What the form of "Call customer" shows.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @return The case data to read and the draft.
   * @throws BcUnknownTaskException If the loan request has no such task.
   * @throws BcTaskNotOpenException If the task is done.
   */
  @Transactional(readOnly = true)
  public CallCustomerView callCustomerForm(
      final String loanRequestNumber,
      final String taskId) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final CallCustomerTaskData draft = openCallTask(loanRequest, taskId).getData();
    return new CallCustomerView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getCustomerPhone(),
        loanRequest.getCustomerPreferredLanguage(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getPromisedAnswerDate(),
        draft.attempts(),
        draft.creditCheckConsent());

  }

  /**
   * Keeps the form of "Call customer" with the task. It changes the task only: the loan request
   * and the process know nothing about a draft.
   *
   * @param loanRequestNumber  The number of the loan request.
   * @param taskId             The id of the user task.
   * @param creditCheckConsent The state of the checkbox.
   */
  public void saveCallCustomerDraft(
      final String loanRequestNumber,
      final String taskId,
      final boolean creditCheckConsent) {

    final var task = openCallTask(loanRequestOf(loanRequestNumber, taskId), taskId);
    final CallCustomerTaskData draft = task.getData();
    task.saveDraft(draft.consentGiven(creditCheckConsent));

  }

  /**
   * "Customer confirmed": the customer agrees to the credit check. The task is completed, the
   * consent is written to the loan request, and the process goes on.
   *
   * @param loanRequestNumber  The number of the loan request.
   * @param taskId             The id of the user task.
   * @param creditCheckConsent The state of the checkbox, which must be set.
   * @param user               The advisor who completes the task.
   * @throws LoanRequestRefusedException If the customer did not agree. The task stays open.
   */
  public void completeCallCustomer(
      final String loanRequestNumber,
      final String taskId,
      final boolean creditCheckConsent,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCallTask(loanRequest, taskId);
    if (!creditCheckConsent) {
      throw new LoanRequestRefusedException(List.of(new Problem(LoanRequestRules.CREDIT_CHECK_CONSENT, "MISSING")));
    }

    final CallCustomerTaskData form = task.getData();
    task.complete(form.consentGiven(true), user);
    loanRequest.setCreditCheckConsent(true);
    loanRequest.setLastActionBy(user);
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' called the customer of loan request '{}', who agrees to the credit check", user,
        loanRequestNumber);

  }

  private Aggregate loanRequestOf(
      final String loanRequestNumber,
      final String taskId) {

    return loanRequests
        .findById(loanRequestNumber)
        .filter(found -> found
            .getTasks()
            .containsKey(taskId))
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, taskId));

  }

  private static Task openCallTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(CallCustomerTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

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
