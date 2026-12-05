# The loan service

One Spring Boot service with two workflow modules, `loan-approval` and `loan-maintenance`, which
report to the Business Cockpit of the bank. The business input is in `requirements/`, `bpmn/`,
`openapi/` and `skills/`; `plan/` says how the service is built, story by story.

The service is complete: both modules with all their processes, the five simulated systems, the
process drivers for the demo scenarios, the parts for the cockpit in German and English, and the
profiles of the four process engines.

- [Start the whole application](#start-the-whole-application)
- [Play the business cases by hand](#play-the-business-cases-by-hand)
- [What you need](#what-you-need)
- [Start the cockpit and its stack](#start-the-cockpit-and-its-stack)
- [Build](#build)
- [Start the service with the simulated systems](#start-the-service-with-the-simulated-systems)
- [The service forgets its data on restart](#the-service-forgets-its-data-on-restart)
- [Durations for a demo](#durations-for-a-demo)
- [Demo scenarios and the process driver](#demo-scenarios-and-the-process-driver)
- [Log in to the cockpit](#log-in-to-the-cockpit)
- [The dev shells](#the-dev-shells)
- [The process engines](#the-process-engines)
- [The tests](#the-tests)
- [The plan](#the-plan)
- [The package: loans and overdrafts](#showcase-package-loans-and-overdrafts)

## Start the whole application

1. [Start the cockpit and its stack](#start-the-cockpit-and-its-stack).
2. Build the service ([Build](#build)). Without the tests: `mvn -B -ntp package -DskipTests -Pcamunda7`.
3. Start the simulator and, with the profile `demo`, the service, in two terminals in the folder
   `showcase-package`:

   ```bash
   java -jar simulator/application/target/simulator-application-0.1.0-SNAPSHOT-runnable.jar
   java -jar application/target/showcase-application.jar --spring.profiles.include=demo
   ```

4. [Play the business cases by hand](#play-the-business-cases-by-hand).

If the cockpit still lists cases of an earlier run of the service, [delete them](#the-service-forgets-its-data-on-restart) first.

## Play the business cases by hand

Everything below needs the [whole application](#start-the-whole-application) running **with the
profile `demo`**: it shortens days to seconds.

### How to work in the cockpit

- Open `http://localhost:8080` (from outside `http://localhost:<8080 + $HOST_PORTOFFSET>`). The
  password of every user is the user name. To work as two users at the same time, use a private
  window or a second browser.
- "All tasks" lists the tasks. A click on the title opens the task in a new window.
- "Call customer" is assigned to the advisor already. Every other task has to be taken with
  **Claim** first; until then the form is read only.
- "Cases" lists the cases. The page of a case shows its status, data, process diagram, history and
  the actions on the case.
- The reference of a document is free text, for example `4711`. The simulation does not look it up.
- **Which document types you add is what counts.** A type which is required and missing ends the
  document check with "Waiting for documents", whatever the references are:

  | Amount in EUR | Add one row for each of |
  |---|---|
  | below 10,000 | Identity document, Proof of income |
  | 10,000 to below 100,000 | also Bank statements |
  | 100,000 and more | also Collateral document |

- Treasury publishes the interest rates only when you ask the simulator. Whenever a loan request has
  the status "Waiting for interest rates", run this in a terminal (`"answeredWith":204` is success):

  ```bash
  curl -s http://localhost:8079/simulator/test-api/treasury/publications
  ```

- With the profile `demo` the customer has 2 minutes to hand in missing documents and 2 minutes to
  sign, the agency 10 seconds to answer; the withdrawal period is 10 seconds (20 seconds from
  10,000 EUR) and the payout runs every 10 seconds.

### The customers

The customer decides what the simulated systems answer.

| Customer number | Name | Score | Behaviour |
|---|---|---|---|
| `C-100001` | Jane Roe | 820 (480 in a portfolio review) | signs at once |
| `C-100002` | John Signing | 680 | signs at once |
| `C-100003` | Jack Nosign | 700 | declines to sign |
| `C-100004` | Jim Avoidance | 650 | never answers |
| `C-100005` | Paula Slow | none, the agency does not answer | signs at once |
| `C-100006` | Rita Low | 350 | rejected |
| `C-100007` | Mark Medium (advisor `erin`) | 520 | signs at once |
| `C-100008` | Nora Nopartner | 790 | no partner bank takes a share |

### The standard steps of a loan request

The use cases below refer to these steps. Term and purpose are free, for example `60` and `Car`.

| Step | User | What to do |
|---|---|---|
| Request | `alice` | Button **Request a loan**: customer number, amount, term, purpose, documents, then **Request** |
| Call customer | `alice` (`erin` for `C-100007`) | Tick "Customer agrees to the credit check", then **Customer confirmed** |
| Check document (one task per document) | `frank` | **Claim**, choose **Accept**, then **Complete** |
| Assess risk (only risk class medium or high) | `bob` | **Claim**, recommendation **Approve**, a comment, for risk class `HIGH` also the collateral, then **Complete** |
| Approve loan (only after Assess risk) | `dave` | **Claim**, decision **Approve**, then **Complete** |
| Interest rates | terminal | The `curl` command above, once the status is "Waiting for interest rates" |
| Check contract | `frank` | **Claim**, tick both checkboxes, then **Complete** |
| Payout | nobody | Wait about 30 seconds: the status becomes "Paid out" |

### Loan requests

| Use case | Customer, amount, documents | Steps | Result |
|---|---|---|---|
| Straight to payout (risk class low) | `C-100001`, 8000, identity + income | Request, Call, Check document, Interest rates, Check contract | Paid out |
| Risk assessment and approval (medium) | `C-100002`, 25000, identity + income + bank statements | all standard steps | Paid out |
| Collateral required (high) | `C-100007`, 25000, identity + income + bank statements | all standard steps, call as `erin` | Paid out |
| Not approved | as above | in "Approve loan" choose **Reject** and give a reason | Rejected |
| Score too low | `C-100006`, 8000, identity + income | Request, Call, Check document | Rejected |
| Very large loan with partner banks | `C-100001`, 150000, all four types | all standard steps. The head of lending is mailed. `PB-NORTH` offers at once, `PB-EAST` refuses, `PB-SOUTH` answers after the reminder and wins; wait about 20 seconds before the interest rates | Paid out |
| No partner bank | `C-100008`, 150000, all four types | up to "Approve loan" | Rejected |
| Customer declines to sign | `C-100003`, 8000, identity + income | up to "Interest rates" | Customer declined |
| Offer expires | `C-100004`, 8000, identity + income | up to "Interest rates", then wait 2 minutes | Offer expired |
| Agency does not answer | `C-100005`, 8000, identity + income | after "Check document" wait 10 seconds. `bob` claims "Rate customer manually", enters score `800` and a source, **Complete**. Then Interest rates, Check contract | Paid out |
| Missing documents, handed in | `C-100001`, 25000, identity only | Request, Call, Check document. Status "Waiting for documents". Within 2 minutes `frank` or `alice` opens the case, **Register missing documents**, adds Proof of income and Bank statements with new references, **Register**. `frank` checks the two new documents. Continue with Interest rates | Paid out after Check contract |
| Rejected document, nothing handed in | `C-100001`, 8000, identity + income | in one "Check document" choose **Reject** with a reason, accept the other, then wait 2 minutes | Incomplete |
| Customer not reached | any | in "Call customer" press **Not reached** three times. The title counts the attempts, the task gets a follow-up date, and after the third time the letter `PLEASE_CALL_US` is sent | task stays open |
| Team lead changes the advisor | any, while "Call customer" is open | `lea` opens the case, **Change advisor**, enters `erin`. The call task moves to `erin` | continues with `erin` |
| Withdrawal | any open loan request | `alice` or `lea` opens the case, **Withdraw loan request**, gives a reason. In "Call customer" the button **Customer withdraws** does the same | Withdrawn |
| Four eyes | `C-100002`, 25000, identity + income + bank statements | let `carol` do "Assess risk". She cannot approve this loan; `dave` can | as `dave` decides |

### Overdraft requests

`alice` presses **Request an overdraft**, enters the customer number, chooses the current account and
the limit, then **Request**. There is no user task (except a manual rating for `C-100005`).

| Customer | Requested limit | Result |
|---|---|---|
| `C-100001` | 1500 | Limit set, 1,500 EUR |
| `C-100002` | 1500 | Limit set, 700 EUR |
| `C-100007` | 600 | Rejected |
| `C-100006` | 1000 | Rejected |

### Portfolio review

1. Pay out a loan of `C-100001` first (use case "Straight to payout"). The register of
   `loan-maintenance` holds only paid-out loans; without one the review ends with "Nothing to
   review".
2. `grace` presses **Start portfolio review**, enters a reason, then **Start**. A second start while
   the review runs is refused.
3. The new score of Jane Roe is 480, so `bob` gets "Assess loan at risk". **Claim**, choose
   **Put on watch list**, enter a comment, **Complete**. There is one task per loan of Jane Roe.
4. The review gets the status "Finished". `grace` and `bob` see it under "Cases".

With the profile `demo` a scheduled review also starts every 10 minutes. It takes only loans which
were not reviewed for a long time, so it usually ends with "Nothing to review".

### Letters and mails

The letters go to the simulator, not to Mailpit. The reference is the case number plus the template:

```bash
curl -s http://localhost:8079/simulator/test-api/correspondence/letters/LR-2026-000001-PLEASE_CALL_US
```

## What you need

Java 25, Maven, Node 24 and Docker. The tests start the cockpit stack themselves (see below), so a
plain `mvn verify` is enough to prove the service.

## Start the cockpit and its stack

The cockpit is in the folders `business-cockpit-backend` and `business-cockpit-ui` of this
repository. In a dev container, the browser outside reaches a port at its number plus
`$HOST_PORTOFFSET`.

1. Start the cockpit with the steps 1 to 5 of
   ["Try it by hand" of the backend](../business-cockpit-backend/README.md#try-it-by-hand): build the
   user interface and the backend, start Keycloak (`8180`), MongoDB (`27017`) and Mailpit (`8025`),
   the nginx image of the user interface (`8081`) and the cockpit (`8080`). Leave out the blueprint
   applications of the later steps.

   The realm `business-cockpit` is imported on the first start of an empty Keycloak. After a
   change of `keycloak/realm.json`, run `docker compose down` and start again.

2. The local npm registry for the packages of the cockpit (`@acme/*`), once:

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

## Build

```bash
mvn -B -ntp verify -Pcamunda7
```

This builds every module, runs all tests (unit, integration with the simulated systems, the
browser login against a real cockpit stack which the tests start themselves) and the coverage gate
of 85 percent instructions in the workflow modules. It builds the parts for the cockpit with npm,
so the `@acme/*` packages must be in `node_modules` (see the Verdaccio step above). Without npm:
add `-Dui.skip=true`; the application then serves no parts. The result is
`application/target/showcase-application.jar` and
`simulator/application/target/simulator-application-0.1.0-SNAPSHOT-runnable.jar`.

## Start the service with the simulated systems

The cockpit has to run on `http://localhost:8080` (see above). Then, in two terminals:

```bash
java -jar simulator/application/target/simulator-application-0.1.0-SNAPSHOT-runnable.jar   # all five systems, port 8079
java -jar application/target/showcase-application.jar                                      # the service, port 8090
```

The service takes the profile `local` by default: every system is the simulator on port 8079 and
the service reports to the cockpit at `http://localhost:8080` (user `bpms-api`, password
`local-bpms-api-password`). Proof that it is up and serves its parts for the cockpit:

```bash
curl -s http://localhost:8090/loan-approval/bc-manifest.json
curl -s http://localhost:8090/loan-maintenance/bc-manifest.json
```

Log in to the cockpit as `alice` (see below): both modules are listed for the users of their
groups. The start prints no warning and no finding of the VanillaBP start check.

The simulator alone (what a developer of another service needs) is the first of the two commands.
It plays the credit agency, core banking, the partner banks, the e-signature service and the
correspondence service below the paths `/credit-agency`, `/core-banking`, `/partner-bank`,
`/e-signature` and `/correspondence`, and treasury through a test API. The test customers are
`C-100001` to `C-100008` (requirement 13.2) and the partner banks `PB-NORTH`, `PB-SOUTH` and
`PB-EAST` (13.3).

### Replace a simulated system by a real one

Every system has a port in the workflow module and an adapter in the application. The profile
`real` replaces all simulated addresses at once; each address is an environment variable:

| System | Variables of the profile `real` |
|--------|--------------------------------|
| core banking | `CORE_BANKING_URL` |
| credit agency | `CREDIT_AGENCY_URL`, `CREDIT_AGENCY_CALLBACK_URL` (where the agency reaches this service) |
| partner banks | `PARTNER_BANK_URL`, `PARTNER_BANK_CALLBACK_URL` |
| e-signature | `E_SIGNATURE_URL`, `E_SIGNATURE_CALLBACK_URL` |
| correspondence | `CORRESPONDENCE_URL` |
| the cockpit | `BUSINESS_COCKPIT_URL`, `BUSINESS_COCKPIT_USERNAME`, `BUSINESS_COCKPIT_PASSWORD` |

```bash
EXTERNAL_SYSTEMS=real \
  CORE_BANKING_URL=https://core.bank.example \
  CREDIT_AGENCY_URL=https://agency.example CREDIT_AGENCY_CALLBACK_URL=https://loans.bank.example/callbacks/credit-agency/ \
  PARTNER_BANK_URL=https://partners.example PARTNER_BANK_CALLBACK_URL=https://loans.bank.example/callbacks/partner-bank/ \
  E_SIGNATURE_URL=https://sign.example E_SIGNATURE_CALLBACK_URL=https://loans.bank.example/callbacks/e-signature/ \
  CORRESPONDENCE_URL=https://letters.example \
  BUSINESS_COCKPIT_URL=http://localhost:8080 BUSINESS_COCKPIT_USERNAME=bpms-api BUSINESS_COCKPIT_PASSWORD=local-bpms-api-password \
  java -jar application/target/showcase-application.jar
```

To replace only one system, stay in `local` and set that key, for example
`--core-banking.client.base-url=https://core.bank.example` (the keys are in
`application/src/main/resources/application-local.yaml`). Treasury is not an adapter: it calls the
endpoint `/interest-rates/publications` of `openapi/treasury.yaml` below the base path of this service, a real treasury needs no change here.

### The service forgets its data on restart

The service keeps its data in an in-memory database (`jdbc:h2:mem:showcase`), but the cockpit
keeps the cases and user tasks in MongoDB. After a restart of the service the cockpit still lists
the old loan requests, and their pages fail with "There is no such loan request" (404 on
`/wm/loan-approval/api/loan-requests/...`). Delete the cases of the modules together with the
restart:

```bash
docker exec business-cockpit-backend-mongodb-1 mongosh --quiet \
  -u business-cockpit -p business-cockpit --authenticationDatabase business-cockpit \
  business-cockpit --eval '
    db.workflow.deleteMany({workflowModuleId: {$in: ["loan-approval", "loan-maintenance"]}});
    db.usertask.deleteMany({workflowModuleId: {$in: ["loan-approval", "loan-maintenance"]}});'
```

Start the service again afterwards.

## Durations for a demo

All durations of the requirement are properties (documented at the property in
`LoanApprovalProperties` and `LoanMaintenanceProperties`). The profile `demo` is the one place which
shortens them to seconds, so a withdrawal period, the payout run, a reminder of a partner bank or
the 2 days of the agency run during a demo:

```bash
java -jar application/target/showcase-application.jar --spring.profiles.include=demo
```

| Property | Bank | Profile `demo` |
|----------|------|----------------|
| `loan-approval.offer-valid-for` | 14 days | 2 minutes |
| `loan-approval.withdrawal-period` | 14 days | 10 seconds |
| `loan-approval.large-loan-withdrawal-period` | 28 days | 20 seconds |
| `loan-approval.payout-run-cron` | every working day 16:00 | every 10 seconds |
| `loan-approval.missing-documents-within` | 14 days | 2 minutes |
| `loan-approval.agency-answer-within` | 2 days | 10 seconds |
| `loan-approval.partner-reminder-after` | 2 days | 10 seconds |
| `loan-approval.partner-answer-within` | 3 days | 25 seconds |
| `loan-maintenance.portfolio-review-cron` | first of the month 06:00 | every 10 minutes |

The task due dates (`call-customer-within`, `promised-answer` and so on) keep the day as their
unit. A case which has started keeps the values it started with.

## Demo scenarios and the process driver

Requirement 13.4 asks that a tester brings a new, real loan request to eleven points with one
action. The process drivers do that: they call the API of the modules as the people of the process
do, and the simulated systems answer. They are not in the normal jar. Build the jar with them and
start it so that the cockpit is the simulator, which can log a person in without a browser (the real
cockpit needs a browser login):

```bash
mvn -B -ntp package -DskipTests -Pcamunda7,test-driver -pl application -am
java -jar simulator/application/target/simulator-application-0.1.0-SNAPSHOT-runnable.jar
java -jar application/target/showcase-application.jar --spring.profiles.include=demo \
  --process-driver.enabled=true --process-driver.login-url=http://localhost:8079 \
  --vanillabp.cockpit.rest.base-url=http://localhost:8079 \
  --spring.http.serviceclient.official-gui-api.base-url=http://localhost:8079/official-api
```

The states and what they are (the profile `demo` makes the waiting ones run in seconds):

| Scenario of 13.4 | State |
|------------------|-------|
| Call customer open | `LOAN_REQUESTED` |
| Documents being checked | `DOCUMENTS_BEING_CHECKED` (`CALL_CUSTOMER_CONFIRMED` is the step before) |
| Waiting for missing documents | `WAITING_FOR_MISSING_DOCUMENTS` |
| Manual rating open | `MANUAL_RATING_OPEN` |
| Risk assessment open | `RISK_ASSESSMENT_OPEN` |
| Approval open | `APPROVAL_OPEN` |
| Waiting for partner banks | `WAITING_FOR_PARTNER_BANKS` |
| Waiting for interest rates | `WAITING_FOR_INTEREST_RATES` |
| Check contract open | `CHECK_CONTRACT_OPEN` |
| Withdrawal period | `WITHDRAWAL_PERIOD` |
| Loan at risk (module loan-maintenance) | `LOAN_AT_RISK` |

By hand, as `alice` (the driver plays the person who calls it; `LOAN_AT_RISK` as `grace`):

```bash
COOKIE=$(curl -si -X POST http://localhost:8079/dev-shell/user/alice | grep -i '^Set-Cookie' | sed 's/Set-Cookie: //;s/;.*//')
curl -s http://localhost:8090/loan-approval/api/process-driver/states
curl -s -H "Cookie: $COOKIE" "http://localhost:8090/loan-approval/api/process-driver/advance-to?state=WITHDRAWAL_PERIOD"
GRACE=$(curl -si -X POST http://localhost:8079/dev-shell/user/grace | grep -i '^Set-Cookie' | sed 's/Set-Cookie: //;s/;.*//')
curl -s -H "Cookie: $GRACE" "http://localhost:8090/loan-maintenance/api/process-driver/advance-to?state=LOAN_AT_RISK"
```

The answer names the new case and the open user task, for example
`{"state":"LOAN_REQUESTED","caseId":"LR-2026-000001","userTaskId":"..."}`. In the dev shell of a
module the page "Process driver" does the same with a click (next section).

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

The realm has more users of the cockpit itself (`jane`, `joe`, `mary`, `clerk`, `officer`,
`visitor`) which this service does not use. `alice` requests loans and calls customers, `lea`
hands a case to another advisor, `frank` checks documents and contracts, `bob` rates and assesses
risk, `carol` assesses and approves (but never the loan she assessed), `dave` approves, `grace`
starts portfolio reviews.

## The dev shells

Each workflow module has the parts for the cockpit in an npm project, with the dev shell which
stands in for the cockpit while somebody works on them. Start the simulator and the application with
the process driver (see "Demo scenarios and the process driver"), after the packages of the cockpit are installed (the Verdaccio steps above, `npm install --userconfig ...`), then:

```bash
cd loan-approval/ui && npm run start          # http://127.0.0.1:5175
cd loan-maintenance/ui && npm run start       # http://127.0.0.1:5176
```

The dev shell page "Process driver" brings a new case to a state of its process. The driver plays
the user who works in the dev shell, so choose an advisor (`alice`) before you use it. It offers every state of the table above
(the page of `loan-approval` the states of that module, the page of `loan-maintenance` `LOAN_AT_RISK`).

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

## The process engines

The engine is a Maven profile of the build, and its name is also the Spring profile with the engine
settings (`application-<engine>.yaml`). The BPMN models exist once per engine below
`<module>/workflow-module/src/main/resources/<module>/processes/<engine>/`.

| Profile | Engine | State |
|---------|--------|-------|
| `-Pcamunda7` (default) | Camunda 7, embedded | the build, all tests and the coverage gate run on it |
| `-Poperaton` | Operaton, embedded fork of Camunda 7 | integration tests and the start were run, see below |
| `-Pcibseven` | CIB seven, embedded fork of Camunda 7 | integration tests and the start were run, see below |
| `-Pcamunda8` | Camunda 8, remote cluster | configured and builds, **never run**: it needs a cluster |

```bash
mvn -B -ntp verify -Poperaton -pl loan-approval/workflow-module,loan-maintenance/workflow-module -am -Dui.skip=true -Djacoco.skip=true
mvn -B -ntp verify -Pcibseven  -pl loan-approval/workflow-module,loan-maintenance/workflow-module -am -Dui.skip=true -Djacoco.skip=true
mvn -B -ntp package -DskipTests -Pcamunda8 -pl application -am   # compiles, cannot be run without a cluster
```

Operaton and CIB seven are forks of Camunda 7 and need no cluster. Their snapshot artifacts come
from the Maven Central snapshot repository, so the first build needs the network. `RiskClassIT`
reads the decision table through the Camunda 7 engine API and is left out of the three other
profiles; their decision table is still run by every test which sends a loan request through the
process. Operaton and CIB seven ran 301 integration tests in `loan-approval` (all but `RiskClassIT`). The profile `camunda8` needs a cluster and
`vanillabp.adapters.camunda8.rest-address` in `application-camunda8.yaml` (the cockpit already
listens on 8080, so a local cluster needs another port or that address changed). With CIB seven
the Cockpit, Tasklist and Admin web applications are not part of the application, because their
current release does not run on Spring Boot 4; Operaton and Camunda 7 have theirs at `/operaton`
and `/camunda`.

## The tests

```bash
mvn -B -ntp verify -Pcamunda7                                  # everything, with the coverage gate
mvn -B -ntp verify -Pcamunda7 -pl loan-approval/workflow-module -am -Dit.test=EndToEndIT \
  -Dtest=NoSuchTest -Dsurefire.failIfNoSpecifiedTests=false -Dfailsafe.failIfNoSpecifiedTests=false \
  -Dui.skip=true -Djacoco.skip=true                            # one integration test
(cd loan-approval/ui && npm test)                              # unit and browser tests of the parts
(cd loan-maintenance/ui && npm test)
sh plan/checks/ac-coverage.sh                                  # every AC-01..AC-52 has a test
python3 -I plan/checks/bpmn-elements.py                        # the models contain every element of bpmn/
```

`EndToEndIT` runs whole journeys across both modules: a loan from the request to the payout, the
register of loan-maintenance, a portfolio review and the decision of the risk team; a rejection;
a withdrawal. `plan/AC-MAP.md` says which test proves which acceptance criterion. The integration
tests start the simulator and the application on free ports; the browser login tests start the
cockpit stack with Docker (`COMPOSE_PROJECT_NAME=<name>` gives them volumes of their own).

## The plan

`plan/INDEX.md` lists the stories and the blueprints taken, `plan/S01.md` to `plan/S32.md` hold the
steps and the notes of each story, `plan/checks/` the check of each story (`sh plan/checks/S32.sh`
runs the whole build and everything above), and `plan/QUESTIONS.md` the questions the skills asked,
each with the default that was taken and `Answer: open`. The models in `bpmn/` stay unchanged; the
copies of the engines have the engine attributes and a few technical steps (waiting, recording a
decision), which `python3 -I plan/checks/bpmn-elements.py -v` lists.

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
