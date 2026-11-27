package com.acme.bank.loanapproval;

import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.model.Aggregate;

import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.WorkflowService;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do. The
 * model of the process {@code loan_approval} is still empty, so no task method exists yet.
 */
@Component
@WorkflowService(
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "loan_approval"))
public class WorkflowTaskHandler {
}
