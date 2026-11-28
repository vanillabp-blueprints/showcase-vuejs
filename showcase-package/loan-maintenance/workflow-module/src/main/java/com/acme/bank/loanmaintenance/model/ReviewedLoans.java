package com.acme.bank.loanmaintenance.model;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReviewedLoans extends JpaRepository<ReviewedLoan, String> {

  List<ReviewedLoan> findByReviewNumber(
      String reviewNumber);

  boolean existsByReviewNumber(
      String reviewNumber);

  /**
   * The loan accounts which a review with this status holds.
   *
   * @param status The status, {@code RUNNING} for the loans which another review holds.
   * @return The numbers of the loan accounts.
   */
  @Query("select r.loanAccountNumber from ReviewedLoan r, LoanMaintenance a where a.reviewNumber = r.reviewNumber and a.status = :status")
  List<String> loanAccountNumbersOfReviews(
      @Param("status") ReviewStatus status);

}
