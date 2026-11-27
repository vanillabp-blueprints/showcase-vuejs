package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;
import java.util.Map;

import com.acme.bank.loanapproval.model.Aggregate;

/**
 * The words the cockpit shows about a loan request, in English and in German. The cockpit picks
 * the language of the user.
 */
final class CaseTitle {

  private static final Locale ENGLISH = Locale.ENGLISH;

  private static final Locale GERMAN = Locale.GERMANY;

  private CaseTitle() {
  }

  /**
   * The title of the case, for example "Loan request LR-2026-000123, Jane Roe, 25,000.00 EUR".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> of(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Loan request " + loanRequest.getLoanRequestNumber() + ", " + loanRequest.customerName() + ", "
            + amount(loanRequest.getAmount(), ENGLISH),
        "de", "Kreditantrag " + loanRequest.getLoanRequestNumber() + ", " + loanRequest.customerName() + ", "
            + amount(loanRequest.getAmount(), GERMAN));

  }

  /**
   * The title of the user task "Call customer", for example "Call Jane Roe about 25,000.00 EUR".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> callCustomer(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Call " + loanRequest.customerName() + " about " + amount(loanRequest.getAmount(), ENGLISH),
        "de", loanRequest.customerName() + " wegen " + amount(loanRequest.getAmount(), GERMAN) + " anrufen");

  }

  /**
   * An amount with thousands separator and two decimals, as the language writes it.
   *
   * @param amount The amount in EUR.
   * @return The amount per language code, for example "25,000.00 EUR" and "25.000,00 EUR".
   */
  static Map<String, Object> amountPerLanguage(
      final BigDecimal amount) {

    return Map.of("en", amount(amount, ENGLISH), "de", amount(amount, GERMAN));

  }

  private static String amount(
      final BigDecimal amount,
      final Locale language) {

    final var format = NumberFormat.getNumberInstance(language);
    format.setMinimumFractionDigits(2);
    format.setMaximumFractionDigits(2);
    return format.format(amount) + " EUR";

  }

}
