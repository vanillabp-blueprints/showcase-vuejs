package com.acme.bank.testdriver.loanmaintenance.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

import lombok.Data;

/**
 * The keys below {@code process-driver}.
 */
@ConfigurationProperties(prefix = "process-driver")
@Data
public class ProcessDriverProperties {

  /** The driver does nothing unless this is true. */
  private boolean enabled = false;

  /** How long a step waits for the API to show its result. */
  private Duration timeout = Duration.ofMinutes(1);

}
