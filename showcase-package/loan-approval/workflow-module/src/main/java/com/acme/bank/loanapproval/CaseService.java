package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the case page: what it shows about a loan request and the actions on the
 * whole case. It never touches VanillaBP: the process is reached through {@link Workflow}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class CaseService {

  /** The name of the field with the new advisor, in the problems the page gets back. */
  static final String ADVISOR = "advisor";

  /** The name of the field with the registered documents, in the problems the page gets back. */
  static final String DOCUMENTS = "documents";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  /**
   * The loan request as the case page shows it, with the actions the user may do.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param groups            The groups of the user who looks at the case.
   * @return What the page shows.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  @Transactional(readOnly = true)
  public CaseView caseOf(
      final String loanRequestNumber,
      final Set<String> groups) {

    final var loanRequest = loanRequestOf(loanRequestNumber);
    return new CaseView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getCustomerNumber(),
        loanRequest.getCustomerPhone(),
        loanRequest.getAdvisor(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getStatus(),
        loanRequest.getPromisedAnswerDate(),
        loanRequest.getCreditScore(),
        loanRequest.getRiskClass(),
        List.copyOf(loanRequest.getDocuments()),
        allowedActions(loanRequest, groups));

  }

  /**
   * "Change advisor": the case gets the new advisor and the team lead is recorded as the person
   * who caused it. If "Call customer" is open, the process takes that task away and opens a new
   * one, which the cockpit assigns to the new advisor.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param newAdvisor        The user name of the new advisor.
   * @param user              The team lead who changes the advisor.
   * @throws UnknownLoanRequestException If there is no such loan request.
   * @throws LoanRequestEndedException   If the case has ended.
   * @throws LoanRequestRefusedException If there is no new advisor, or it is the advisor of the case.
   */
  public void changeAdvisor(
      final String loanRequestNumber,
      final String newAdvisor,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber);
    if (!loanRequest.isOpen()) {
      throw new LoanRequestEndedException(loanRequestNumber);
    }
    final var advisor = (newAdvisor == null) ? "" : newAdvisor.strip();
    final var problems = new ArrayList<Problem>();
    if (advisor.isEmpty()) {
      problems.add(new Problem(ADVISOR, "MISSING"));
    } else if (advisor.equals(loanRequest.getAdvisor())) {
      problems.add(new Problem(ADVISOR, "SAME"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final var before = loanRequest.getAdvisor();
    loanRequest.setAdvisor(advisor);
    loanRequest.setLastActionBy(user);
    workflow.caseChanged(loanRequest);
    if (openCallOf(loanRequest).isPresent()) {
      workflow.advisorChanged(loanRequest);
    }

    log.info("'{}' handed loan request '{}' from '{}' to '{}'", user, loanRequestNumber, before, advisor);

  }

  /**
   * "Register missing documents": the customer handed in new documents after the bank asked for
   * them. They are added to the loan request, the process goes back to the document check, and
   * only the new documents get a task. Documents which were accepted stay accepted.
   *
   * <p>
   * The loan request is locked first. A button pressed twice, or two people registering at the
   * same moment, change the case once: the second one finds the case no longer waiting.
   * </p>
   *
   * @param loanRequestNumber The number of the loan request.
   * @param handedIn          The new documents, one row each.
   * @param user              The advisor or clerk who registers them.
   * @throws UnknownLoanRequestException                 If there is no such loan request.
   * @throws LoanRequestNotWaitingForDocumentsException If the loan request does not wait for documents.
   * @throws LoanRequestRefusedException                 If there is no row, a row has no type or no archive
   *                                                     reference, or a reference is there already.
   */
  public void registerMissingDocuments(
      final String loanRequestNumber,
      final List<DocumentHandedIn> handedIn,
      final String user) {

    final var loanRequest = loanRequests
        .lockedById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));
    if (loanRequest.getStatus() != LoanRequestStatus.WAITING_FOR_DOCUMENTS) {
      throw new LoanRequestNotWaitingForDocumentsException(loanRequestNumber);
    }
    final var problems = registeredDocumentsProblems(loanRequest, handedIn);
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    loanRequest.registerDocuments(handedIn);
    loanRequest.setStatus(LoanRequestStatus.CHECKING_DOCUMENTS);
    loanRequest.setLastActionBy(user);
    workflow.caseChanged(loanRequest);
    workflow.missingDocumentsReceived(loanRequest);

    log.info("'{}' registered {} document(s) for loan request '{}'", user, handedIn.size(), loanRequestNumber);

  }

  private static List<Problem> registeredDocumentsProblems(
      final Aggregate loanRequest,
      final List<DocumentHandedIn> handedIn) {

    if ((handedIn == null) || handedIn.isEmpty()) {
      return List.of(new Problem(DOCUMENTS, "MISSING"));
    }
    final var incomplete = handedIn
        .stream()
        .anyMatch(document -> (document.documentType() == null) || (document.archiveReference() == null)
            || document.archiveReference().isBlank());
    if (incomplete) {
      return List.of(new Problem(DOCUMENTS, "INCOMPLETE"));
    }
    final var known = new HashSet<String>();
    loanRequest
        .getDocuments()
        .forEach(document -> known.add(document.archiveReference()));
    final var duplicate = handedIn
        .stream()
        .anyMatch(document -> !known.add(document.archiveReference()));
    return duplicate ? List.of(new Problem(DOCUMENTS, "DUPLICATE")) : List.of();

  }

  private static List<CaseAction> allowedActions(
      final Aggregate loanRequest,
      final Set<String> groups) {

    final var actions = new ArrayList<CaseAction>();
    if (loanRequest.isOpen() && groups.contains(Groups.TEAM_LEADS)) {
      actions.add(CaseAction.CHANGE_ADVISOR);
    }
    final var mayRegister = groups.contains(Groups.ADVISORS) || groups.contains(Groups.BACK_OFFICE);
    if (mayRegister && (loanRequest.getStatus() == LoanRequestStatus.WAITING_FOR_DOCUMENTS)) {
      actions.add(CaseAction.REGISTER_MISSING_DOCUMENTS);
    }
    return actions;

  }

  private static Optional<Task> openCallOf(
      final Aggregate loanRequest) {

    return loanRequest
        .getTasks()
        .values()
        .stream()
        .filter(Task::isOpen)
        .filter(task -> task.holds(CallCustomerTaskData.class))
        .findFirst();

  }

  private Aggregate loanRequestOf(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));

  }

}
