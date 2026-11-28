package com.acme.bank.loanmaintenance.model;

import java.time.OffsetDateTime;

import org.hibernate.annotations.DynamicUpdate;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import io.vanillabp.spi.service.SyncWithBPMS;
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
 * The workflow aggregate of a portfolio review: one entity per workflow instance, holding everything
 * the process needs to know. There are no process variables.
 *
 * <p>
 * The entity has a name of its own, because one persistence unit cannot hold the aggregates of
 * two workflow modules both called {@code Aggregate}. It is {@code @DynamicUpdate}, so a
 * transaction writes only the columns it changed. No attribute reaches the BPMS unless it says
 * so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Entity(name = "LoanMaintenance")
@Table(name = "LOAN_MAINTENANCE")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class Aggregate {

  /** The number of the review, for example {@code PR-2026-000007}, the natural id of the case. */
  @Id
  private String reviewNumber;

  /** How the review started. */
  @Enumerated(EnumType.STRING)
  private ReviewKind kind;

  @Enumerated(EnumType.STRING)
  private ReviewStatus status;

  /** The user who pressed the button, or {@code system} for a scheduled review. */
  private String requestedBy;

  /** Why the risk manager asked for the review. Empty for a scheduled review. */
  private String reason;

  private OffsetDateTime startedAt;

  /** When the review ended. Empty while it runs. */
  private OffsetDateTime finishedAt;

  /** How many loans the review took. */
  private int loansSelected;

  /**
   * Whether the selection holds a loan. The gateway "Any loans to review?" reads it, and the path
   * "no", which spends nothing, is the default flow.
   */
  @SyncWithBPMS
  public boolean isAnyLoans() {

    return loansSelected > 0;

  }

}
