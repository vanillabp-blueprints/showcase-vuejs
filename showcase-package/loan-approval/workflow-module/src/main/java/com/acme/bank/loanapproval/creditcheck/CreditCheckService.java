package com.acme.bank.loanapproval.creditcheck;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.creditrating.CreditAnswer;
import com.acme.bank.externalsystems.creditrating.CreditAnswers;
import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.externalsystems.creditrating.UnknownInquiryException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the credit check. It never touches VanillaBP: the process is reached
 * through {@link CreditCheckWorkflow}, and the BPMS reaches it through
 * {@link CreditCheckTaskHandler}. The credit agency reaches it through {@link CreditAnswers}.
 */
@Slf4j
@Service
@Transactional
public class CreditCheckService implements CreditAnswers {

  @Autowired
  private CreditRating creditRating;

  @Autowired
  private CreditCheckCounters counters;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private CreditCheckWorkflow workflow;

  @Autowired
  private Clock clock;

  /** The kinds of case which ask for credit checks, each one with its way to take the result. */
  private final Map<Asker, AskingCase> askingCases;

  public CreditCheckService(
      final List<AskingCase> askingCases) {

    this.askingCases = askingCases
        .stream()
        .collect(Collectors.toMap(AskingCase::asker, Function.identity()));

  }

  /**
   * Another case asks for a credit check. The credit check gets its number and starts by the
   * message "Credit check requested".
   *
   * @param request Who asks, for which case, and about whom.
   * @return The number of the new credit check.
   */
  public String requested(
      final CreditCheckRequest request) {

    final var requestedAt = OffsetDateTime.now(clock);
    final var customer = request.customer();
    final var creditCheck = CreditCheck
        .builder()
        .creditCheckNumber(nextCreditCheckNumber(requestedAt.getYear()))
        .status(CreditCheckStatus.WAITING_FOR_AGENCY)
        .askedBy(request.askedBy())
        .askingCaseNumber(request.askingCaseNumber())
        .lastActionBy(request.requestedBy())
        .requestedAt(requestedAt)
        .customerNumber(customer.customerNumber())
        .customerFirstName(customer.firstName())
        .customerLastName(customer.lastName())
        .customerDateOfBirth(customer.dateOfBirth())
        .customerStreet(customer.street())
        .customerPostalCode(customer.postalCode())
        .customerCity(customer.city())
        .customerCountry(customer.country())
        .build();

    workflow.requested(creditCheck);

    log.info("Credit check '{}' was asked for by {} '{}' about customer '{}'", creditCheck.getCreditCheckNumber(),
        request.askedBy(), request.askingCaseNumber(), customer.customerNumber());

    return creditCheck.getCreditCheckNumber();

  }

  /**
   * "Ask credit agency": the agency gets the inquiry and gives its reference. The bank's own
   * reference is the number of the credit check. A second delivery of the task asks nothing: the
   * agency knows the reference already.
   *
   * @param creditCheck The credit check.
   */
  public void askCreditAgency(
      final CreditCheck creditCheck) {

    if (creditCheck.getAgencyReference() != null) {
      log.info("The agency was asked for credit check '{}' before", creditCheck.getCreditCheckNumber());
      return;
    }

    final var agencyReference = creditRating.ask(new Inquiry(
        creditCheck.getCreditCheckNumber(),
        creditCheck
            .getAskedBy()
            .purpose(),
        new Inquiry.Person(
            creditCheck.getCustomerNumber(),
            creditCheck.getCustomerFirstName(),
            creditCheck.getCustomerLastName(),
            creditCheck.getCustomerDateOfBirth(),
            creditCheck.getCustomerStreet(),
            creditCheck.getCustomerPostalCode(),
            creditCheck.getCustomerCity(),
            creditCheck.getCustomerCountry())));
    creditCheck.setAgencyReference(agencyReference);

    log.info("The agency took credit check '{}' as '{}'", creditCheck.getCreditCheckNumber(), agencyReference);

  }

  /**
   * The agency answers. The score is taken once: an answer which comes again, also with another
   * score, changes nothing. The agency finds the credit check by the number of the bank or by
   * its own reference.
   *
   * @param answer What the agency reported.
   * @throws UnknownInquiryException If neither reference belongs to a credit check.
   */
  @Override
  public void take(
      final CreditAnswer answer) throws UnknownInquiryException {

    final var creditCheck = creditChecks
        .lockedById(answer.reference())
        .or(() -> creditChecks.lockedByAgencyReference(answer.agencyReference()))
        .orElseThrow(() -> new UnknownInquiryException(answer));

    if (creditCheck.getScore() != null) {
      log.info("The score of credit check '{}' came before, so the answer '{}' changes nothing",
          creditCheck.getCreditCheckNumber(), answer.agencyReference());
      return;
    }

    creditCheck.setScore(answer.score());
    creditCheck.setReportedAt(answer.reportedAt());
    workflow.agencyAnswered(creditCheck);

    log.info("The agency reported the score {} for credit check '{}'", answer.score(),
        creditCheck.getCreditCheckNumber());

  }

  /**
   * "Report result": the score goes to the case which asked, once. The case may not wait for it
   * any more. It decides what that means, the credit check finishes either way.
   *
   * @param creditCheck The credit check.
   */
  public void reportResult(
      final CreditCheck creditCheck) {

    if (creditCheck.getResultReportedAt() != null) {
      return;
    }

    askingCases
        .get(creditCheck.getAskedBy())
        .creditCheckFinished(creditCheck.getAskingCaseNumber(), creditCheck.getCreditCheckNumber(),
            creditCheck.getScore());
    creditCheck.setResultReportedAt(OffsetDateTime.now(clock));

  }

  /**
   * The process ended. Whatever the notification brings, it arrives at least once, so this sets
   * the final status and the time and nothing else.
   *
   * @param creditCheck The credit check which ended.
   */
  public void ended(
      final CreditCheck creditCheck) {

    creditCheck.setStatus(CreditCheckStatus.FINISHED);
    if (creditCheck.getFinishedAt() == null) {
      creditCheck.setFinishedAt(OffsetDateTime.now(clock));
    }

  }

  /**
   * The next number of a credit check, for example {@code CC-2026-004711}. The counter of the
   * year is locked until the end of the transaction, so two requests never get the same number.
   */
  private String nextCreditCheckNumber(
      final int year) {

    final var counter = counters
        .lockedFor(year)
        .orElseGet(() -> new CreditCheckCounter(year, 0));
    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("CC-%d-%06d", year, counter.getTaken());

  }

}
