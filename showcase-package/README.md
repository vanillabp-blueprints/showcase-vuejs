# The loan service

One Spring Boot service with two workflow modules, `loan-approval` and `loan-maintenance`, which
report to the Business Cockpit of the bank. The business input is in `requirements/`, `bpmn/`,
`openapi/` and `skills/`; `plan/` says how the service is built, story by story.

Where the service stands: the layout, the two modules with their access groups, the application
with the profiles of the four process engines, the simulator, the process drivers and the dev
shells exist, and the application registers both modules at the cockpit. The processes come with
the next stories.

## What you need

Java 25, Maven, Node 24 and Docker. The tests start the cockpit stack themselves (see below), so a
plain `mvn verify` is enough to prove the service.

## Start the cockpit and its stack

The cockpit is in the folders `business-cockpit-backend` and `business-cockpit-ui` of this
repository. In a dev container, the browser outside reaches a port at its number plus
`$HOST_PORTOFFSET`.

1. Keycloak (`8180`), MongoDB (`27017`) and Mailpit (`8025`):

   ```bash
   cd business-cockpit-backend
   . ./local-ports.sh && docker compose up -d
   ```

   The realm `business-cockpit` is imported on the first start of an empty Keycloak. After a
   change of `keycloak/realm.json`, run `docker compose down` and start again.
2. The cockpit on `http://localhost:8080`:

   ```bash
   mvn -o spring-boot:run -pl application -Dspring-boot.run.profiles=local
   ```

3. The local npm registry for the packages of the cockpit (`@acme/*`), once:

   ```bash
   cd business-cockpit-ui
   cp -n .npmrc.example .npmrc
   docker compose up -d --build
   npm run build && npm run publish:npm
   ```

   Verdaccio 7 answers 401 to a token it did not issue. If your user `~/.npmrc` has the line
   `//localhost:4873/:_authToken=fake`, get a token of the registry and hand the install a
   configuration with it:

   ```bash
   curl -s -X PUT -H 'content-type: application/json' -d '{"name":"admin","password":"admin"}' \
     http://localhost:4873/-/user/org.couchdb.user:admin
   # write the token as //localhost:4873/:_authToken=<token> into a file, then:
   npm install --userconfig <that file>
   ```

## Start the service

```bash
mvn verify -Pcamunda7                 # builds and tests everything
java -jar application/target/showcase-application.jar   # port 8090, profile local
```

The profile `local` points every surrounding system at the simulator on port 8079 and reports to
the cockpit at `http://localhost:8080` (user `bpms-api`, password `local-bpms-api-password`).
Start the simulator with `mvn -pl simulator/application spring-boot:run`. The process engine is a
Maven profile: `-Pcamunda7` (the default), `-Pcamunda8`, `-Poperaton` or `-Pcibseven`; the build
and the tests run on Camunda 7, the others are configured for a manual test. The process drivers
join the application with the profile `test-driver` next to the engine
(`-Pcamunda7,test-driver`) and the property `process-driver.enabled=true`.

The build runs `npm run build` in `loan-approval/ui` and `loan-maintenance/ui` (Maven module `ui`
of each) and packs the parts for the cockpit into a JAR. The application takes both JARs and
serves them: `http://localhost:8090/loan-approval/bc-manifest.json` is what the cockpit loads
below `/wm/loan-approval/`. The packages of the cockpit have to be installed in `node_modules`
first (see the Verdaccio steps above); `-Dui.skip=true` builds without npm and the JARs hold no
parts then.

**Who may do what.** The module asks the cockpit who sent a request (the official GUI API, with
the cookie of the login) and answers 403 to anybody but an advisor for "Request a loan" and for
the form of "Call customer". The application sets the address of the cockpit for it in
`application-local.yaml` (`spring.http.serviceclient.official-gui-api.base-url`). Without that
address nobody is known and these calls are refused.

## Log in to the cockpit

Open `http://localhost:8080` (from outside `http://localhost:<8080 + $HOST_PORTOFFSET>`). The
password of every user is the name of the user.

| User    | Groups                   | Sees the modules                |
|---------|--------------------------|---------------------------------|
| `alice` | `ADVISORS`               | `loan-approval`                 |
| `erin`  | `ADVISORS`               | `loan-approval`                 |
| `lea`   | `TEAM_LEADS`             | `loan-approval`                 |
| `frank` | `BACK_OFFICE`            | `loan-approval`                 |
| `bob`   | `RISK_TEAM`              | `loan-approval`, `loan-maintenance` |
| `carol` | `RISK_TEAM`, `APPROVERS` | `loan-approval`, `loan-maintenance` |
| `dave`  | `APPROVERS`              | `loan-approval`                 |
| `grace` | `RISK_MANAGERS`          | `loan-approval`, `loan-maintenance` |
| `john`  | none                     | nothing                         |

## The dev shells

Each workflow module has the parts for the cockpit in an npm project, with the dev shell which
stands in for the cockpit while somebody works on them. Start the simulator, the application with
the profile `test-driver`, then:

```bash
cd loan-approval/ui && npm install && npm run start          # http://127.0.0.1:5175
cd loan-maintenance/ui && npm install && npm run start       # http://127.0.0.1:5176
```

The dev shell page "Process driver" brings a new case to a state of its process. The driver plays
the user who works in the dev shell, so choose an advisor (`alice`) before you use it. It reaches
`LOAN_REQUESTED` (the call waits for the advisor), `CALL_CUSTOMER_CONFIRMED` (the documents go to
the back office) and `DOCUMENTS_BEING_CHECKED` (three tasks "Check document" are open at the same
time; the open task of the answer is one of them).

In the dev shell of `loan-approval` choose the user `alice` in the header. She sees the button
"Request a loan", and the form of requirement 5.1 opens from it. Choose `john` or `lea` and the
button is gone. The customer numbers of the simulated core banking are `C-100001` to `C-100008`.
The advisor opens the task "Call customer" in the dev shell at `/tasks/<id>`: the case data is on
top, the checkbox "Customer agrees to the credit check" below, **Save** keeps a draft and
**Customer confirmed** completes the task. The back office (`frank`) opens one of the three tasks
"Check document" at `/tasks/<id>`: the document and the amount are on top, the decision (accept or
reject), the reason for a rejection and a note below; **Save** keeps a draft and **Complete** makes
the decision count. Find the task ids with
`GET /wm/loan-approval/api/loan-requests/<number>/check-documents`. The form needs the application with `npm run start` pointing at it (default `127.0.0.1:8090`, set
`WORKFLOW_MODULE_ADDRESS` for another address) and the simulator on port 8079.

`npm test` in `loan-approval/ui` builds the parts, runs the unit tests and the browser tests. Three
browser tests load the built parts like the cockpit does (the button, the forms of "Call
customer" and "Check document"), with the module API answered in the browser. The other one starts the simulator, the application and the dev shell on free ports and
fills the form in Chromium against them, so run `mvn verify` first, which builds the two jars.
On a new machine run `npx playwright install chromium` once.

---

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
