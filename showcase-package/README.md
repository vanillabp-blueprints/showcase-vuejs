# Showcase package: loans and overdrafts

This package is a complete job for a coding agent. It describes one service of a fictional retail
bank, in business terms only, and asks the agent to build it with the public skills `vanillabp`
and `business-cockpit-creator`. The same package is used twice: once for a Spring Boot service and
once for a Quarkus service. It is also a test of the skills: with different models, the result
should be the same service.

## Before you start: fill in the cockpit placeholders

The service connects to a Business Cockpit that exists already. Create it first with the skill
`business-cockpit-creator`. Then replace every `{{COCKPIT_...}}` placeholder in the table at the
top of the start prompt you use, `PROMPT-springboot.md` or `PROMPT.md`. Each row says what
the value is: the address of the cockpit, its repositories, its UI framework, the npm registry,
scope and packages (types, module kit, module host, theme, dev shell), the Maven repository, the
types jar and the backend artifacts, the login with groups and test users, and the languages.
The groups and test users the cockpit needs are listed in section 3 of the requirement.

Also replace `{{PROCESS_ENGINE}}` under the platform line with the process engine the service
shall run on. Without it the skill `vanillabp` has to ask, and the agent would only note the
question and take a default.

## The files

**`PROMPT-springboot.md`** and **`PROMPT.md`** are the two start prompts. Give one of them,
unchanged apart from the placeholders, to the agent in a fresh workspace together with the rest of
this package. They say what to build (one service with the workflow modules `loan-approval` and
`loan-maintenance`, connected to the existing cockpit), where the business input is, and what
"done" means. They make no technical choices except the platform. The two files are the same
except for the line `Platform:`, which says **Spring Boot** in one and **Quarkus** in the other.
Questions a skill asks and the package does not answer do not stop the agent: it writes them with
the default it takes into the questions file of its plan and goes on, so a run needs nobody to
watch it.

**`requirements/BUSINESS-REQUIREMENTS.md`** is the business requirement, for a product owner and a
developer alike. It covers roles and groups, every process step with its rule, the decision tables,
deadlines and messages, what each person sees and does in the cockpit (tasks, forms, case pages,
header buttons), the surrounding systems, simulated systems with test data, demo scenarios, 52
acceptance criteria and a glossary. Its appendix lists ideas that were left out and why.

**`bpmn/loan_approval.bpmn`** is the loan request from the request to payout, with the call to the
customer, the document check, the credit check, the risk assessment with an escalation for very
large loans, the approval, partner bank offers with reminder and deadline, the wait for the daily
interest rates, the contract signature with three possible answers, the withdrawal period, the
payout run, and the withdrawal by the customer at any time. `bpmn/loan_approval.png` shows it.

**`bpmn/document_check.bpmn`** is the document check, a section of the loan request drawn as a
process of its own, with one task per document. `bpmn/document_check.png` shows it.

**`bpmn/credit_check.bpmn`** is the credit check, a case of its own that three other processes use.
It asks the credit agency and has a manual rating when the agency does not answer within 2 days.
`bpmn/credit_check.png` shows it.

**`bpmn/overdraft_request.bpmn`** is the overdraft request, which uses the same credit check and
grants a share of the requested limit. `bpmn/overdraft_request.png` shows it.

**`bpmn/portfolio_review.bpmn`** is the portfolio review of the module `loan-maintenance`. It starts
every month or on request, gets a fresh credit check per loan, and lets the risk team assess loans
at risk. `bpmn/portfolio_review.png` shows it.

All BPMN files are business models: no engine extensions, no expressions, no conditions, no timer
values. Timers carry their duration in the name and documentation. Each file has a complete
diagram, and the reused credit check and the surrounding systems are drawn as closed pools.

**`openapi/core-banking.yaml`** is the bank's core banking system: customer data, loan payout and
overdraft limits.

**`openapi/credit-agency.yaml`** is the external credit agency, which answers later through a
callback.

**`openapi/partner-bank.yaml`** is the API every partner bank offers: an offer request, a reminder,
and the answer through a callback.

**`openapi/e-signature.yaml`** is the e-signature service: create and void an envelope, and the
callback for a signed or declined contract.

**`openapi/correspondence.yaml`** is the bank's letter and e-mail service, with one template per
letter the requirement names.

**`openapi/treasury.yaml`** is the endpoint the service offers to treasury, which publishes the
interest rates every working day.

**`skills/code-review/SKILL.md`** and **`skills/testing/SKILL.md`** are two general skills: how
code is reviewed (names that read like small sentences, comments that say why, plain English) and
how it is tested (acceptance tests first, coverage per platform with a gate, shared test
utilities). Install them next to the other skills of the fresh workspace, or leave them in the
package; the start prompts point to them.
