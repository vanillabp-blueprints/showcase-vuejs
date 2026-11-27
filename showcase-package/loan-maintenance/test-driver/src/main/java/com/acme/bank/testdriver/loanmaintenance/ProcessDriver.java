package com.acme.bank.testdriver.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Component;

import lombok.extern.slf4j.Slf4j;

/**
 * Brings a case of the module to a named state through the API of the module, never through the
 * BPMS. A test calls {@link #advanceTo(ProcessState)} and starts there.
 */
@Slf4j
@Component
public class ProcessDriver {

  @Autowired
  private ApplicationContext steps;

  /**
   * Runs the step which finishes the state.
   *
   * @param state The state to reach.
   * @return What the driver learned on the way.
   * @throws ProcessStateNotReachedException If the case did not reach the state.
   */
  public Scenario advanceTo(
      final ProcessState state) {

    final var scenario = new Scenario();
    steps.getBean(state.finishedBy()).run(scenario);
    scenario.setState(state);
    log.info("The case reached the state {}", state);
    return scenario;

  }

}
