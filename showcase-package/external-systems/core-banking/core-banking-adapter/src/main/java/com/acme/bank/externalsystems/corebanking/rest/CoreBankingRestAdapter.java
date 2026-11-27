package com.acme.bank.externalsystems.corebanking.rest;

import java.util.Optional;

import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.externalsystems.corebanking.api.client.CoreBankingClient;

/**
 * The core banking over REST: the port implemented with the generated client.
 */
public class CoreBankingRestAdapter implements CoreBanking {

  private final CoreBankingClient client;

  public CoreBankingRestAdapter(
      final CoreBankingClient client) {

    this.client = client;

  }

  @Override
  public Optional<Customer> customer(
      final String customerNumber) {

    try {

      final var found = client.getCustomer(customerNumber);
      final var address = found.address();
      return Optional.of(new Customer(
          found.customerNumber(),
          found.firstName(),
          found.lastName(),
          found.dateOfBirth(),
          found.phone(),
          found.email(),
          found
              .preferredLanguage()
              .getValue(),
          new Customer.Address(address.street(), address.postalCode(), address.city(), address.country()),
          found.advisor(),
          found
              .currentAccounts()
              .stream()
              .map(account -> account.iban())
              .toList()));

    } catch (HttpClientErrorException.NotFound unknown) {

      return Optional.empty();

    }

  }

}
