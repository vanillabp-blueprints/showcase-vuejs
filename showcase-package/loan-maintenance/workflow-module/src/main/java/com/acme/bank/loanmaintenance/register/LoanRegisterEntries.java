package com.acme.bank.loanmaintenance.register;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LoanRegisterEntries extends JpaRepository<LoanRegisterEntry, String> {
}
