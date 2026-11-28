package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.RiskClass;

/**
 * What the case page shows about a loan request, and what the user who looks at it may do.
 *
 * @param loanRequestNumber  The number of the loan request.
 * @param customerName       First and last name of the customer.
 * @param customerNumber     The number of the customer in core banking.
 * @param customerPhone      The phone number of the customer.
 * @param advisor            The user name of the advisor of the case.
 * @param amount             The amount in EUR.
 * @param termMonths         The term in months.
 * @param purpose            What the customer wants the money for.
 * @param status             Where the loan request stands.
 * @param promisedAnswerDate By when the bank promised an answer.
 * @param creditScore        The score from 0 to 1000, empty until the credit check reported it.
 * @param riskClass          The risk class, empty until the decision table decided it.
 * @param documents          The documents of the loan request with the result of their check, once there is one.
 * @param allowedActions     The actions the user may do now, in the order the page shows them.
 */
public record CaseView(
    String loanRequestNumber,
    String customerName,
    String customerNumber,
    String customerPhone,
    String advisor,
    BigDecimal amount,
    int termMonths,
    String purpose,
    com.acme.bank.loanapproval.model.LoanRequestStatus status,
    LocalDate promisedAnswerDate,
    Integer creditScore,
    RiskClass riskClass,
    List<DocumentHandedIn> documents,
    List<CaseAction> allowedActions) {
}
