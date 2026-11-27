package com.acme.bank.simulator.corebanking;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.simulator.testapi.server.CoreBankingApi;
import com.acme.bank.simulator.testapi.server.model.LoanPayoutRecord;

/**
 * The part of the test API which tells what the simulated core banking paid out. The paths and the
 * parameters come from {@link CoreBankingApi}, generated from
 * {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class CoreBankingTestApiController implements CoreBankingApi {

  @Autowired
  private LoanPayouts payouts;

  @Override
  public ResponseEntity<LoanPayoutRecord> loanPayout(
      final String loanRequestNumber) {

    final var found = payouts
        .payout(loanRequestNumber)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "Core banking never paid out a loan for " + loanRequestNumber + "."));
    final var request = found.request;
    return ResponseEntity.ok(new LoanPayoutRecord(
        found.loanAccountNumber,
        request.loanRequestNumber(),
        request.customerNumber(),
        request.amount(),
        request.termMonths(),
        request.interestRatePercent(),
        request.monthlyInstalment(),
        request.payoutIban(),
        (request.partnerBankId() == null)
            ? null
            : request
                .partnerBankId()
                .getValue(),
        found.paidOutAt,
        found.requestsReceived.get(),
        1));

  }

}
