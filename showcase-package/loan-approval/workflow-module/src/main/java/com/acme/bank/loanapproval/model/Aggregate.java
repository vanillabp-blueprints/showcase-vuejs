package com.acme.bank.loanapproval.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.hibernate.annotations.DynamicUpdate;

import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.MapKey;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * The workflow aggregate of a loan request: one entity per workflow instance, holding everything
 * the process needs to know. There are no process variables.
 *
 * <p>
 * The entity has a name of its own, because one persistence unit cannot hold the aggregates of
 * two workflow modules both called {@code Aggregate}. It is {@code @DynamicUpdate}, so a
 * transaction writes only the columns it changed. No attribute reaches the BPMS unless it says
 * so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * <p>
 * The data of the customer is a copy of what core banking said when the loan request was taken.
 * A change of the customer file later does not change a running loan request.
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Entity(name = "LoanApproval")
@Table(name = "LOAN_APPROVAL")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class Aggregate {

  /** The number of the loan request, the natural id of the case. */
  @Id
  private String loanRequestNumber;

  @Enumerated(EnumType.STRING)
  private LoanRequestStatus status;

  private String requestedBy;

  private OffsetDateTime requestedAt;

  /**
   * The user who caused the latest change. The cockpit does not notify this user about what the
   * change opens: nobody needs a notification about the task their own click made.
   */
  private String lastActionBy;

  /** The day by which the bank has promised the customer an answer. */
  private LocalDate promisedAnswerDate;

  /** The user name of the advisor of the customer in core banking. This is the advisor of the case. */
  private String advisor;

  private String customerNumber;

  private String customerFirstName;

  private String customerLastName;

  private LocalDate customerDateOfBirth;

  private String customerStreet;

  private String customerPostalCode;

  private String customerCity;

  private String customerCountry;

  private String customerPhone;

  private String customerEmail;

  private String customerPreferredLanguage;

  /** The current account the loan is paid out to. */
  private String customerCurrentAccount;

  private BigDecimal amount;

  private int termMonths;

  private String purpose;

  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "LOAN_APPROVAL_DOCUMENT", joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"))
  private List<DocumentHandedIn> documents = new ArrayList<>();

  /**
   * Whether the customer agreed to the credit check on the phone. Empty until the advisor
   * completes "Call customer", which is the only thing which writes it: a draft never reaches
   * this attribute.
   */
  private Boolean creditCheckConsent;

  /**
   * The user tasks of this loan request, each a row of its own. Loaded lazily, when somebody
   * reads it: a service task or the start of the process never needs the tasks, and the list
   * grows with every task the process opens. So read it inside a transaction of the service. It
   * is left out of {@code equals} and {@code hashCode}, which would load it.
   */
  @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
  @MapKey(name = "taskId")
  @JoinTable(
      name = "LOAN_APPROVAL_TASKS",
      joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"),
      inverseJoinColumns = @JoinColumn(name = "TASK_ID"))
  @Builder.Default
  @EqualsAndHashCode.Exclude
  @ToString.Exclude
  private Map<String, Task> tasks = new HashMap<>();

  /**
   * The full name of the customer, as titles and forms show it.
   *
   * @return First and last name.
   */
  public String customerName() {

    return customerFirstName + " " + customerLastName;

  }

  /**
   * A user task of this loan request.
   *
   * @param taskId The id the BPMS gave the task.
   * @return The task, or nothing if this loan request has no task of that id.
   */
  public Optional<Task> getTask(
      final String taskId) {

    return Optional.ofNullable(tasks.get(taskId));

  }

  /**
   * Adds a user task the BPMS just opened.
   *
   * @param task The new task.
   */
  public void addTask(
      final Task task) {

    tasks.put(task.getTaskId(), task);

  }

}
