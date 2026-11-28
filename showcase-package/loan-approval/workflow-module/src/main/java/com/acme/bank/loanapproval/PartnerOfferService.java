package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.partneroffer.OfferRequest;
import com.acme.bank.externalsystems.partneroffer.PartnerAnswer;
import com.acme.bank.externalsystems.partneroffer.PartnerAnswers;
import com.acme.bank.externalsystems.partneroffer.PartnerOffer;
import com.acme.bank.externalsystems.partneroffer.UnknownOfferRequestException;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.loanapproval.model.PartnerOfferRules;
import com.acme.bank.loanapproval.partner.PartnerRequestReference;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the partner banks of a very large loan: it chooses the partner banks which
 * are asked, asks each of them for half of the amount, takes what each of them answers and chooses
 * the best valid offer. It never touches VanillaBP: the process is reached through {@link Workflow},
 * and the BPMS reaches it through {@link WorkflowTaskHandler}. The partner banks reach it through
 * {@link PartnerAnswers}.
 */
@Slf4j
@Service
@Transactional
public class PartnerOfferService implements PartnerAnswers {

  @Autowired
  private PartnerOffer partnerOffer;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * "Determine partner banks": the loan request is about to wait for the partner banks. It keeps
   * the active partner banks, which the section "Get partner offer" runs for, and the status says
   * so. A second delivery of the task keeps the same list.
   *
   * @param loanRequest The loan request, which needs a partner share.
   */
  public void determinePartnerBanks(
      final Aggregate loanRequest) {

    loanRequest
        .getPartnerBanksAsked()
        .clear();
    loanRequest
        .getPartnerBanksAsked()
        .addAll(properties.activePartnerBanks());
    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_PARTNER_BANKS);
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' asks the partner banks {} for a share of {} EUR", loanRequest.getLoanRequestNumber(),
        loanRequest.getPartnerBanksAsked(), PartnerOfferRules.shareOf(loanRequest.getAmount()));

  }

  /**
   * "Request partner offer": one partner bank is asked to take half of the amount. The runs for the
   * partner banks are at the same time, so this method writes only the row of its own partner bank.
   * It locks the loan request until the transaction ends, so an answer which comes at once finds
   * the row, and a second delivery of the task finds it too and asks nobody again.
   *
   * @param loanRequest   The loan request, which has its risk class and its score.
   * @param partnerBankId The partner bank this run asks: the element of the loop.
   * @throws IllegalStateException If the loan request has no risk class, no score or no amount.
   */
  public void requestOffer(
      final Aggregate loanRequest,
      final String partnerBankId) {

    final var number = loanRequest.getLoanRequestNumber();
    final var locked = loanRequests
        .lockedById(number)
        .orElseThrow(() -> new IllegalStateException("There is no loan request '" + number + "'"));
    if (locked
        .partnerAnswerOf(partnerBankId)
        .isPresent()) {
      log.info("The partner bank '{}' was asked about loan request '{}' before", partnerBankId, number);
      return;
    }
    if ((locked.getRiskClass() == null) || (locked.getCreditScore() == null) || (locked.getAmount() == null)) {
      throw new IllegalStateException("Loan request '" + number
          + "' has no risk class, score or amount, so no partner bank can be asked for a share");
    }

    final var reference = PartnerRequestReference.of(number, partnerBankId);
    final var partnerReference = partnerOffer.request(new OfferRequest(
        partnerBankId,
        reference,
        number,
        PartnerOfferRules.shareOf(locked.getAmount()),
        locked.getAmount(),
        locked.getTermMonths(),
        locked
            .getRiskClass()
            .name(),
        locked.getCreditScore()));
    locked.addPartnerAnswer(PartnerBankAnswer.asked(reference, partnerBankId, partnerReference, OffsetDateTime.now(clock)));

    log.info("The partner bank '{}' was asked about loan request '{}' as '{}'", partnerBankId, number, partnerReference);

  }

  /**
   * A partner bank answers. The loan request and the row are found by the reference of the request,
   * and the partner reference has to be the one the partner bank gave. The answer is taken once: an
   * answer which comes again, also with other numbers, changes nothing. An offer is judged with the
   * day it arrives.
   *
   * @param answer What the partner bank answered.
   * @throws UnknownOfferRequestException If no request of a loan request has this reference.
   */
  @Override
  public void take(
      final PartnerAnswer answer) throws UnknownOfferRequestException {

    final var loanRequest = PartnerRequestReference
        .loanRequestNumberOf(answer.requestReference())
        .flatMap(loanRequests::lockedById)
        .orElseThrow(() -> new UnknownOfferRequestException(answer));
    final var asked = loanRequest
        .getPartnerAnswers()
        .values()
        .stream()
        .filter(row -> row
            .getRequestReference()
            .equals(answer.requestReference()))
        .filter(row -> row
            .getPartnerReference()
            .equals(answer.partnerReference()))
        .findFirst()
        .orElseThrow(() -> new UnknownOfferRequestException(answer));
    if (!asked.isWaiting()) {
      log.info("The answer of '{}' to '{}' came before, so this one changes nothing", asked.getPartnerBankId(),
          answer.requestReference());
      return;
    }

    final var now = OffsetDateTime.now(clock);
    if (answer.outcome() == PartnerAnswer.Outcome.OFFER) {
      final var valid = PartnerOfferRules.isValid(loanRequest.getAmount(), answer.shareAmount(),
          answer.fundingMarginPercent(), answer.validUntil(), LocalDate.now(clock.withZone(properties.payoutRunZone())));
      asked.takeOffer(answer.fundingMarginPercent(), answer.shareAmount(), answer.validUntil(), valid, now);
      log.info("The partner bank '{}' offers {} EUR at {} % until {} for loan request '{}', the offer is {}",
          asked.getPartnerBankId(), answer.shareAmount(), answer.fundingMarginPercent(), answer.validUntil(),
          loanRequest.getLoanRequestNumber(), valid ? "valid" : "not valid");
    } else {
      asked.takeRefusal(answer.refusalReason(), now);
      log.info("The partner bank '{}' refuses loan request '{}': {}", asked.getPartnerBankId(),
          loanRequest.getLoanRequestNumber(), answer.refusalReason());
    }
    workflow.caseChanged(loanRequest);
    workflow.partnerAnswered(loanRequest, asked.getPartnerBankId());

  }

  /**
   * "Choose best offer": the valid offer with the lowest funding margin, the first one if two are
   * the same. The loan request keeps the partner bank, or that nobody made a valid offer.
   *
   * @param loanRequest The loan request, after every run of "Get partner offer" is done.
   */
  public void chooseBestOffer(
      final Aggregate loanRequest) {

    final var best = PartnerOfferRules.best(loanRequest
        .getPartnerAnswers()
        .values(), loanRequest.getPartnerBanksAsked());
    loanRequest.takePartnerChoice(best
        .map(PartnerBankAnswer::getPartnerBankId)
        .orElse(null));

    log.info("Loan request '{}': {}", loanRequest.getLoanRequestNumber(), best
        .map(chosen -> "the partner bank '" + chosen.getPartnerBankId() + "' is chosen with "
            + chosen.getFundingMarginPercent() + " %")
        .orElse("no partner bank made a valid offer"));

  }

}
