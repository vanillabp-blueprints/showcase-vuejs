package com.acme.bank.loanmaintenance;

import org.springframework.stereotype.Component;

import com.acme.bank.loanmaintenance.model.Aggregate;

import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.WorkflowService;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do. The
 * model of the process {@code portfolio_review} is still empty, so no task method exists yet.
 */
@Component
@WorkflowService(
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "portfolio_review"))
public class WorkflowTaskHandler {
}
