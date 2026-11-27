package com.acme.bank.testdriver.loanmaintenance.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurationExcludeFilter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.ComponentScan.Filter;
import org.springframework.context.annotation.FilterType;

import com.acme.bank.testdriver.loanmaintenance.ProcessDriver;

import lombok.extern.slf4j.Slf4j;

/**
 * Wires the process driver of the module only if {@code process-driver.enabled} is {@code true}.
 */
@Slf4j
@AutoConfiguration
@ConditionalOnBooleanProperty("process-driver.enabled")
@ComponentScan(
    basePackageClasses = ProcessDriver.class,
    nameGenerator = ProcessDriverBeanNameGenerator.class,
    // The scan reaches this class as well. Registered twice, it would be applied twice.
    excludeFilters = @Filter(type = FilterType.CUSTOM, classes = AutoConfigurationExcludeFilter.class))
@EnableConfigurationProperties(ProcessDriverProperties.class)
public class ProcessDriverAutoConfiguration {

  public ProcessDriverAutoConfiguration() {

    log.warn("The process driver of 'loan-maintenance' is on. It creates cases on request."
        + " Never switch it on in production.");

  }

}
