package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.ContractToSign;
import com.acme.bank.externalsystems.esignature.SignatureEvent;
import com.acme.bank.externalsystems.esignature.SignatureEvents;
import com.acme.bank.externalsystems.esignature.UnknownEnvelopeException;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.contract.ContractPdf;
import com.acme.bank.loanapproval.contract.ContractReference;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the contract: it makes the contract, sends it for signing and takes what
 * the customer did. It never touches VanillaBP: the process is reached through {@link Workflow},
 * and the BPMS reaches it through {@link WorkflowTaskHandler}. The e-signature service reaches
 * it through {@link SignatureEvents}.
 */
@Slf4j
@Service
@Transactional
public class ContractService implements SignatureEvents {

  @Autowired
  private ContractSigning contractSigning;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * "Send contract for signing": the service makes the PDF and hands it to the e-signature
   * service, which sends it to the customer by e-mail. The customer can sign until the offer
   * expires. A second delivery of the task sends nothing: the envelope exists already.
   *
   * @param loanRequest The loan request, which has its offer.
   */
  public void sendForSigning(
      final Aggregate loanRequest) {

    if (loanRequest.getContractEnvelopeId() != null) {
      log.info("The contract of loan request '{}' was sent before as '{}'", loanRequest.getLoanRequestNumber(),
          loanRequest.getContractEnvelopeId());
      return;
    }

    final var expiresAt = OffsetDateTime
        .now(clock)
        .plus(properties.offerValidFor());
    loanRequest.setOfferExpiresAt(expiresAt);
    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_SIGNATURE);
    final var number = loanRequest.getLoanRequestNumber();
    final var envelopeId = contractSigning.send(new ContractToSign(
        ContractReference.of(number),
        "Loan contract " + number,
        ContractPdf.of(loanRequest),
        new ContractToSign.Signer(
            loanRequest.customerName(),
            loanRequest.getCustomerEmail(),
            loanRequest.getCustomerPreferredLanguage()),
        expiresAt));
    loanRequest.setContractEnvelopeId(envelopeId);
    workflow.caseChanged(loanRequest);

    log.info("The contract of loan request '{}' went to the signer as '{}', valid until {}", number, envelopeId,
        expiresAt);

  }

  /**
   * The e-signature service reports. The loan request is found by the reference of the contract,
   * which is its number. The signature is taken once: an event which comes again, also with
   * another moment, changes nothing. A customer who declines changes nothing either, since the
   * case keeps waiting until the offer expires.
   *
   * @param event What the signer did.
   * @throws UnknownEnvelopeException If no loan request has a contract with this reference.
   */
  @Override
  public void take(
      final SignatureEvent event) throws UnknownEnvelopeException {

    final var loanRequest = ContractReference
        .loanRequestNumberOf(event.documentReference())
        .flatMap(loanRequests::lockedById)
        .filter(found -> (found.getContractEnvelopeId() == null)
            || found
                .getContractEnvelopeId()
                .equals(event.envelopeId()))
        .orElseThrow(() -> new UnknownEnvelopeException(event));

    if (event.outcome() == SignatureEvent.Outcome.DECLINED) {
      log.info("The customer of loan request '{}' declined to sign: {}", loanRequest.getLoanRequestNumber(),
          event.declineReason());
      return;
    }
    if (loanRequest.getContractSignedAt() != null) {
      log.info("The signature of loan request '{}' came before, so the event of '{}' changes nothing",
          loanRequest.getLoanRequestNumber(), event.envelopeId());
      return;
    }

    loanRequest.setContractSignedAt(event.occurredAt());
    loanRequest.setStatus(LoanRequestStatus.CHECKING_CONTRACT);
    workflow.contractSigned(loanRequest);

    log.info("The customer of loan request '{}' signed on {}", loanRequest.getLoanRequestNumber(),
        loanRequest.signingDate());

  }

}
