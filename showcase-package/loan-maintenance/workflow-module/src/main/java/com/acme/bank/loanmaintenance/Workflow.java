package com.acme.bank.loanmaintenance;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Outgoing half of the contact with the BPMS: the application tells the process what happened.
 * The only class which will hold the {@code ProcessService}. The business steps add their
 * methods here.
 */
@Component
@Transactional
public class Workflow {
}
