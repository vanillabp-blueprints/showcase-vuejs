package com.acme.bank.loanmaintenance.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * One loan a portfolio review took: the row of the case page and the claim on the loan. While the
 * review runs, no other review takes the loan (requirement 9.3).
 *
 * <p>
 * The row is not part of the aggregate. The loans of a review run side by side, and every run
 * writes the row of its own loan and no other, so the runs do not overwrite each other.
 * </p>
 */
@Entity(name = "ReviewedLoan")
@Table(name = "REVIEWED_LOAN")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReviewedLoan {

  /** The review number and the loan account number, which together are the natural id. */
  @Id
  private String id;

  private String reviewNumber;

  private String loanAccountNumber;

  private String customerNumber;

  private String customerName;

  /** The last known score when the review took the loan. */
  private int oldScore;

  /**
   * The id of a row.
   *
   * @param reviewNumber      The number of the review.
   * @param loanAccountNumber The number of the loan account.
   * @return The id.
   */
  public static String idOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    return reviewNumber + "/" + loanAccountNumber;

  }

}
