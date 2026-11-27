package com.acme.bank.loanapproval.model;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * One document the customer handed in. The document itself lies in the document archive of the
 * bank, so the loan request keeps only its type, the number in that archive and, once the back
 * office checked it, the decision.
 *
 * @param documentType     What kind of document it is.
 * @param archiveReference The reference number in the document archive.
 * @param decision         What the back office decided, empty until the document is checked. A
 *                         document which was accepted once stays accepted.
 * @param reason           Why the back office rejected the document, empty otherwise.
 * @param note             What the clerk wrote to the reason, empty if nothing.
 */
@Embeddable
public record DocumentHandedIn(
    @Enumerated(EnumType.STRING) DocumentType documentType,
    String archiveReference,
    @Enumerated(EnumType.STRING) CheckDecision decision,
    @Enumerated(EnumType.STRING) RejectionReason reason,
    String note) {

  /**
   * A document which nobody checked yet.
   *
   * @param documentType     What kind of document it is.
   * @param archiveReference The reference number in the document archive.
   */
  public DocumentHandedIn(
      final DocumentType documentType,
      final String archiveReference) {

    this(documentType, archiveReference, null, null, null);

  }

  /**
   * Whether the back office accepted the document.
   *
   * @return True after an accepting check.
   */
  public boolean isAccepted() {

    return decision == CheckDecision.ACCEPT;

  }

  /**
   * Whether nobody checked the document yet. It is the one the next check has to look at.
   *
   * @return True until a check decided.
   */
  public boolean isUnchecked() {

    return decision == null;

  }

  /**
   * The same document with the result of a check.
   *
   * @param checkDecision What the clerk decided.
   * @param rejection     Why the clerk rejected it, empty for an accepted document.
   * @param clerksNote    What the clerk wrote.
   * @return The checked document.
   */
  public DocumentHandedIn checkedAs(
      final CheckDecision checkDecision,
      final RejectionReason rejection,
      final String clerksNote) {

    return new DocumentHandedIn(documentType, archiveReference, checkDecision, rejection, clerksNote);

  }

}
