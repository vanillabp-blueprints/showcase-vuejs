package com.acme.bank.loanapproval.creditcheck;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.hibernate.annotations.DynamicUpdate;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * The workflow aggregate of a credit check: a case of its own with its own number. It knows who
 * asked, for which case and for which customer, and nothing else about the asking case. The
 * data of the customer is a copy of what the asking case handed over.
 *
 * <p>
 * The entity is {@code @DynamicUpdate}: the callback of the agency and the task of the process
 * write the same row at about the same time, each its own columns. No attribute reaches the
 * BPMS unless it says so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Entity(name = "CreditCheck")
@Table(name = "CREDIT_CHECK")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class CreditCheck {

  /** The number of the credit check, the natural id of the case. */
  @Id
  private String creditCheckNumber;

  @Enumerated(EnumType.STRING)
  private CreditCheckStatus status;

  @Enumerated(EnumType.STRING)
  private Asker askedBy;

  /** The number of the case which asked: a loan request, an overdraft request or a portfolio review. */
  private String askingCaseNumber;

  /** The user who caused the request, or the system. The cockpit does not notify this user about it. */
  private String lastActionBy;

  private OffsetDateTime requestedAt;

  private String customerNumber;

  private String customerFirstName;

  private String customerLastName;

  private LocalDate customerDateOfBirth;

  private String customerStreet;

  private String customerPostalCode;

  private String customerCity;

  private String customerCountry;

  /** The reference the agency gave the inquiry. Empty until the agency was asked. */
  private String agencyReference;

  /** The score from 0 to 1000, higher is better. Empty until a score is known. */
  private Integer score;

  /** When the agency made its report. */
  private OffsetDateTime reportedAt;

  /** When the score was given to the case which asked. It is given once. */
  private OffsetDateTime resultReportedAt;

  private OffsetDateTime finishedAt;

  /**
   * The full name of the customer, as titles show it.
   *
   * @return First and last name.
   */
  public String customerName() {

    return customerFirstName + " " + customerLastName;

  }

}
