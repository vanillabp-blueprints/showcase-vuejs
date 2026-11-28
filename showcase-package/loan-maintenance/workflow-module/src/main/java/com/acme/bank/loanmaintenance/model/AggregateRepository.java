package com.acme.bank.loanmaintenance.model;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AggregateRepository extends JpaRepository<Aggregate, String> {

  /**
   * Whether a review of this kind has this status.
   *
   * @param kind   How the review started.
   * @param status What the review is doing.
   * @return True if there is one.
   */
  boolean existsByKindAndStatus(
      ReviewKind kind,
      ReviewStatus status);

}
