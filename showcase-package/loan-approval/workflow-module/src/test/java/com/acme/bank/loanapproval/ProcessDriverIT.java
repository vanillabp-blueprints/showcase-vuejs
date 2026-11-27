package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.processdriver.client.ProcessDriverApi;
import com.acme.bank.testdriver.loanapproval.ProcessDriver;
import com.acme.bank.testdriver.loanapproval.ProcessState;

@DisplayName("The process driver of loan-approval")
class ProcessDriverIT extends ScenarioTest {

  @Autowired
  private ProcessDriver driver;

  private final ProcessDriverApi processDriver = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT)))
      .build()
      .createClient(ProcessDriverApi.class);

  @Test
  void aCaseIsBroughtToTheFirstStateInJava() {

    final var scenario = driver.advanceTo(ProcessState.MODULE_READY);

    assertThat(scenario.getState()).isEqualTo(ProcessState.MODULE_READY);
    assertThat(scenario.openUserTaskId()).isEmpty();

  }

  @Test
  void theDevShellListsTheStatesAndBringsACaseToOneOfThem() {

    assertThat(processDriver.states()).containsExactly("MODULE_READY", "LOAN_REQUESTED");
    assertThat(processDriver.advanceTo("MODULE_READY").state()).isEqualTo("MODULE_READY");

  }

  @Test
  void aNewLoanRequestIsBroughtToTheStateRequested() {

    final var reached = processDriver.advanceTo("LOAN_REQUESTED");

    assertThat(reached.state()).isEqualTo("LOAN_REQUESTED");
    assertThat(reached.caseId()).matches("LR-[0-9]{4}-[0-9]{6}");

  }

  @Test
  void anUnknownStateIsRefusedWithTheKnownStates() {

    assertThatThrownBy(() -> processDriver.advanceTo("NOWHERE"))
        .isInstanceOf(HttpClientErrorException.BadRequest.class)
        .hasMessageContaining("MODULE_READY");

  }

}
