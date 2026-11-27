package com.acme.bank.loanapproval.model;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * One document the customer handed in. The document itself lies in the document archive of the
 * bank, so the loan request keeps only its type and the number in that archive.
 *
 * @param documentType     What kind of document it is.
 * @param archiveReference The reference number in the document archive.
 */
@Embeddable
public record DocumentHandedIn(
    @Enumerated(EnumType.STRING) DocumentType documentType,
    String archiveReference) {
}
