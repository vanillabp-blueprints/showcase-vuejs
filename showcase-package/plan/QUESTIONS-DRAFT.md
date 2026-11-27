## ASK-001 The test users of PROMPT.md and of requirement section 3 differ

Story: S01
Date: 2026-11-27
Default taken: `business-cockpit-backend/keycloak/realm.json` keeps every group and every user it had (`jane`, `joe`, `mary`, `clerk`, `officer`, `visitor`, the groups `LOAN_APPROVAL_*` and so on) and adds the six groups of requirement section 3 (`ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS`, `RISK_MANAGERS`). The users `alice`, `erin`, `lea`, `bob`, `carol`, `dave` and `john` exist in PROMPT.md with the old groups (`LOAN_APPROVAL_REQUEST_LOAN` ...) and in the requirement with the new ones; they get the groups of the requirement, `john` none. `frank` and `grace` are new.
Why this default: the acceptance criteria and the access groups of the modules are written in the groups of the requirement, and the requirement says that `john` sees nothing. A user name cannot have two sets of groups.
Answer: open

## ASK-002 The Maven group id and the base package

Story: S01
Date: 2026-11-27
Default taken: group id `com.acme.bank`, version `0.1.0-SNAPSHOT`, packages `com.acme.bank.loanapproval` and `com.acme.bank.loanmaintenance` (the plan names them).
Why this default: the plan names base package and group id.
Answer: open

## ASK-003 The package `@acme/bc-theme` ships without `src/tokens.css`

Story: S01
Date: 2026-11-27
Default taken: the dev shell package `@acme/bc-dev-shell-vue` imports `@acme/bc-theme/src/tokens.css`, but the published `@acme/bc-theme@0.1.0-SNAPSHOT` lists only `dist` under `files`, so a dev server cannot start. The cockpit was not changed (a republish needs an unpublish, which was refused). The `vite.config.ts` of both UI projects maps the import to `business-cockpit-ui/packages/bc-theme/src/tokens.css` of the checkout next to this project (or to `BC_THEME_TOKENS`) as long as the installed package has no such file. Fix in the cockpit: `"files": ["dist", "src"]` in `packages/bc-theme/package.json`, publish again, and delete the mapping.
Why this default: the dev shells have to start, and the cockpit is not part of this job.
Answer: open

## ASK-004 The port of the application

Story: S01
Date: 2026-11-27
Default taken: the application listens on 8090, the simulator on 8079. The cockpit has 8080, so the workflow modules tell it their address `http://localhost:8090/<module id>`.
Why this default: 8080 belongs to the cockpit that runs beside the application.
Answer: open

## ASK-005 One README for the package and for the service

Story: S01
Date: 2026-11-27
Default taken: the service README (how to start, how to log in, the dev shells) stands on top of `README.md`, above the text which describes the package. The later stories add the demo scenarios there.
Why this default: the job says the README of the service is `README.md`, and the file existed already.
Answer: open

## ASK-006 Ports and adapters without operations, and parts of the modules

Story: S01
Date: 2026-11-27
Default taken: every port of `external-systems` is an interface without methods (except core banking, which reads a customer), every adapter wires itself with the generated client and implements what its port offers, and the simulator plays the systems whose operations a step calls. The operations come with the story which first needs them. The only part of each module for the cockpit is the dev shell page "Process driver", which brings a case to the state `MODULE_READY` ("the module answers"). The empty models have a start and an end event; the end events carry no business name.
Why this default: the story says "nothing in the modules which only a later story uses".
Answer: open

## ASK-007 The BPMS profiles other than camunda7 are configured, not tested

Story: S01
Date: 2026-11-27
Default taken: `application-camunda8.yaml`, `application-operaton.yaml` and `application-cibseven.yaml` come from the blueprint. For camunda8 the address of the cluster (`rest-address`) stays `http://localhost:8080`, which is the address of the cockpit in development; point it at the cluster for a manual test.
Why this default: the build and the tests use only camunda7 (PROMPT.md).
Answer: open

## ASK-008 Who may request a loan, checked by the module?

Story: S02
Date: 2026-11-27
Default taken: only the header button is limited to `ADVISORS`. The endpoint `POST /loan-approval/api/loan-requests` does not check the group of the caller, because the cockpit forwards the request without handing the module a verified user. The form sends the user name of the advisor in the field `requestedBy`, and the module keeps it as the requester. The module does not trust it for rights.
Why this default: requirement 11.6 limits the button, not the call. A check in the module needs the cockpit to pass the identity of the user on, which this job does not build.
Answer: open

## ASK-009 The "Call customer" task exists without form and rules

Story: S02
Date: 2026-11-27
Default taken: the model copy has the user task `Task_CallCustomer` with the form key `callCustomer` and a task method which does nothing, followed by an end event without a name. The task has no title, no assignment, no due date and no form yet. The cockpit shows it under the name of the task in the model.
Why this default: the story ends the process after the call and names the task without its rules. The rules of the task come with the next story.
Answer: open

## ASK-010 The module's UI is not served by the application yet

Story: S02
Date: 2026-11-27
Default taken: the built parts (`bc-manifest.json` with `Header`, `StartForm` and `WorkflowList`) are produced by `npm run build` in `loan-approval/ui` and tested in a browser, and the dev shell shows them. The application does not serve them yet: `/loan-approval/bc-manifest.json` answers 404, so the real cockpit shows no button and no columns of this module until the UI jar is built and put into the application (blueprint `cockpit-user-task-application`).
Why this default: the story asks for the parts in the dev shell. Packaging the UI as a jar is a delivery step of its own.
Answer: open

## ASK-011 Who is the initiator of a report

Story: S02
Date: 2026-11-27
Default taken: `initiator-source` stays `system`, so every report of a loan request names the system as the initiator, also the first one which an advisor caused. The advisor who requested the loan is kept on the loan request (`requestedBy`, `requestedAt`).
Why this default: the notification rule for the requester (the cockpit does not notify the person who caused a change) belongs to the tasks, and the initiator of each report needs the user of each action.
Answer: open

## ASK-012 The amount in the case list is a text per language

Story: S02
Date: 2026-11-27
Default taken: the amount and the status of a loan request go into the details of the case as `{en, de}` texts, such as "25,000.00 EUR" and "25.000,00 EUR", and the columns have the type `i18n`. A column of this kind sorts and filters by that text, not by the number.
Why this default: requirement 4 says the cockpit shows amounts with a thousands separator in the language of the user, and the cockpit has no money column.
Answer: open
