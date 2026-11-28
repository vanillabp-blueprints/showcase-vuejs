package com.acme.bank.loanmaintenance;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashSet;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.config.LoanMaintenanceAutoConfiguration;
import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewCounter;
import com.acme.bank.loanmaintenance.model.ReviewCounters;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.review.LoanSelectionRules;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException;
import com.acme.bank.loanmaintenance.review.ReviewRequestRules;
import com.acme.bank.loanmaintenance.review.ReviewStillRunningException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the module. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches the module through {@link WorkflowTaskHandler}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class Service {

  /** The user of a review which no person started. */
  static final String SYSTEM = "system";

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewCounters counters;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * The id of this workflow module, as the cockpit knows it.
   *
   * @return The id.
   */
  public String moduleId() {

    return LoanMaintenanceAutoConfiguration.WORKFLOW_MODULE_ID;

  }

  /**
   * A risk manager asks for a portfolio review. The review takes its number and starts at "Portfolio
   * review requested". While another requested review runs, nothing starts.
   *
   * @param reason      Why the risk manager asks for it.
   * @param requestedBy The risk manager, the user the cockpit says is logged in.
   * @return The number of the new review.
   * @throws ReviewRefusedException      If the reason is missing or too long.
   * @throws ReviewStillRunningException If a requested review runs.
   */
  public String request(
      final String reason,
      final String requestedBy) {

    final var problems = ReviewRequestRules.problemsOf(reason);
    if (!problems.isEmpty()) {
      throw new ReviewRefusedException(problems);
    }

    final var startedAt = OffsetDateTime.now(clock);
    final var counter = lockedCounterOf(startedAt.getYear());
    // The counter is locked, so a second press waits here until the first review is taken.
    if (reviews.existsByKindAndStatus(ReviewKind.REQUESTED, ReviewStatus.RUNNING)) {
      throw new ReviewStillRunningException();
    }

    final var review = Aggregate
        .builder()
        .reviewNumber(nextNumber(counter))
        .kind(ReviewKind.REQUESTED)
        .status(ReviewStatus.RUNNING)
        .requestedBy(requestedBy)
        .reason(reason.strip())
        .startedAt(startedAt)
        .build();

    workflow.requested(review);

    log.info("Portfolio review '{}' was requested by '{}': {}", review.getReviewNumber(), requestedBy, review.getReason());

    return review.getReviewNumber();

  }

  /**
   * The schedule fired: the review of the month starts. Nobody asked for it, so the system is the
   * user and there is no reason.
   *
   * @return The aggregate of the new review. VanillaBP saves it before the process goes on.
   */
  public Aggregate scheduled() {

    final var startedAt = OffsetDateTime.now(clock);
    final var review = Aggregate
        .builder()
        .reviewNumber(nextNumber(lockedCounterOf(startedAt.getYear())))
        .kind(ReviewKind.SCHEDULED)
        .status(ReviewStatus.RUNNING)
        .requestedBy(SYSTEM)
        .startedAt(startedAt)
        .build();

    log.info("The scheduled portfolio review '{}' starts", review.getReviewNumber());

    return review;

  }

  /**
   * "Select loans for review": the review takes the loans of the rule of its kind (see
   * {@link LoanSelectionRules}) and holds them. A register without a loan which is due ends the
   * review at once with the status "Nothing to review". A task which is delivered twice selects
   * once: the loans of the first run are held by this review, and a second run would find none.
   *
   * @param review The review.
   */
  public void selectLoans(
      final Aggregate review) {

    if ((review.getStatus() != ReviewStatus.RUNNING) || reviewedLoans.existsByReviewNumber(review.getReviewNumber())) {
      log.info("Portfolio review '{}' selected its loans before", review.getReviewNumber());
      return;
    }

    final var heldByOtherReview = new HashSet<>(reviewedLoans.loanAccountNumbersOfReviews(ReviewStatus.RUNNING));
    final var selected = LoanSelectionRules.select(review.getKind(), register.allLocked(), heldByOtherReview,
        LocalDate.now(clock));
    reviewedLoans.saveAll(selected
        .stream()
        .map(loan -> ReviewedLoan
            .builder()
            .id(ReviewedLoan.idOf(review.getReviewNumber(), loan.getLoanAccountNumber()))
            .reviewNumber(review.getReviewNumber())
            .loanAccountNumber(loan.getLoanAccountNumber())
            .customerNumber(loan.getCustomerNumber())
            .customerName(loan.getCustomerName())
            .oldScore(loan.getLastKnownScore())
            .build())
        .toList());
    review.setLoansSelected(selected.size());
    if (selected.isEmpty()) {
      review.setStatus(ReviewStatus.NOTHING_TO_REVIEW);
      review.setFinishedAt(OffsetDateTime.now(clock));
    }
    workflow.caseChanged(review);

    log.info("Portfolio review '{}' ({}) takes {} loans", review.getReviewNumber(), review.getKind(), selected.size());

  }

  private ReviewCounter lockedCounterOf(
      final int year) {

    return counters
        .lockedFor(year)
        .orElseGet(() -> new ReviewCounter(year, 0));

  }

  /**
   * The next number of a review, for example {@code PR-2026-000007}. The counter of the year is
   * locked until the end of the transaction, so two reviews never get the same number.
   */
  private String nextNumber(
      final ReviewCounter counter) {

    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("PR-%d-%06d", counter.getReviewYear(), counter.getTaken());

  }

}
