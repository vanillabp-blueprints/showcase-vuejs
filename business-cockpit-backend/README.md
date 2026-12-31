# Business Cockpit backend

The application of the Business Cockpit on the `business-cockpit` library, one Maven project.

1. [Try it by hand](#try-it-by-hand)<br>
   Run the whole cockpit with its user interface and demo data, step by step.
2. [Starting it](#starting-it)<br>
   Start MongoDB, Mailpit and the application on a developer's machine.
3. [Environment of a deployment](#environment-of-a-deployment)<br>
   The environment variables a deployment sets.
4. [Health and operations](#health-and-operations)<br>
   What the platform asks, and what the user of operations may do.
5. [Behind an ingress](#behind-an-ingress)<br>
   Which forwarded headers the cockpit and the workflow modules may trust.
6. [The order of the builds](#the-order-of-the-builds)<br>
   What has to be there before this repository, and how a new user interface gets in.
7. [Developing the user interface](#developing-the-user-interface)<br>
   Let the backend pass the user interface to the dev server.
8. [Test users and groups](#test-users-and-groups)<br>
   Who can log in locally, and how Keycloak reads a changed user again.

## Try it by hand

The whole cockpit with the user interface and demo data from the VanillaBP blueprint applications. To
try it with the loan service of this repository instead, see
[`showcase-package/README.md`](../showcase-package/README.md#start-the-whole-application).

Run the commands from the workspace root `/workspaces/showcase-vuejs` (the variable `WS` holds it; elsewhere, set `WS` to your checkout) unless a step says another folder.
You need Docker, Java 25, Maven and Node.js 24. Each step tells you in which terminal it runs; the steps 5 and 7 keep a terminal busy, so use one terminal for each.

1. Build the user interface (once, and after every change of it):

   ```sh
   cd $WS/business-cockpit-ui
   npm ci
   npm run build
   ```

2. Build the backend (once, and after every change of it):

   ```sh
   cd $WS/business-cockpit-backend
   mvn -B package -DskipTests
   ```

3. Start MongoDB, Mailpit and Keycloak. In a dev container the browser outside reaches a service at its port plus `$HOST_PORTOFFSET`; `local-ports.sh` sets the matching ports, so Keycloak also listens at 8180 + offset and the login works from outside. Source it in every terminal of the steps 3 and 5:

   ```sh
   cd $WS/business-cockpit-backend
   . ./local-ports.sh
   docker compose up -d --wait
   ```

4. Start the user interface as the nginx image (the backend passes every path it does not know to port 8081):

   ```sh
   cd $WS/business-cockpit-ui
   docker build -t business-cockpit-ui -f docker/Dockerfile .
   docker run -d --name business-cockpit-ui -p 8081:80 business-cockpit-ui
   ```

5. Start the backend with the profile `local` (this terminal stays busy; the cockpit is ready when the log says `Started CockpitApplication`):

   ```sh
   cd $WS/business-cockpit-backend
   . ./local-ports.sh
   mvn -B spring-boot:run -Dspring-boot.run.profiles=local
   ```

6. Open http://localhost:8080 and log in. Outside the dev container, open `http://localhost:<8080 + HOST_PORTOFFSET>` instead (38080 with the offset 30000); the services listen on 0.0.0.0, and Keycloak is at `<8180 + offset>`, Mailpit at `<8025 + offset>`. Always use this address, never the one of the nginx image. The password of every user equals its name:

   | User | Groups | What the user sees |
   |---|---|---|
   | `clerk` | `clerks` | the tasks and cases of every module without an access group |
   | `officer` | `LOAN_OFFICERS` | the same, and the button "Request a loan" of the header blueprint |
   | `visitor` | none | nothing |

   [Test users and groups](#test-users-and-groups) lists every user, also the ones of the loan service.

   Mailpit shows the notification mails at http://localhost:8025. The Keycloak admin console is at http://localhost:8180 (`admin`, `admin`).

7. Fill the cockpit with demo data. The blueprint applications of `vanillabp-blueprints/blueprints` are workflow modules which report to the cockpit. All three register the module `loan-approval`, so run one, look at what it shows, stop it with `Ctrl+C`, and start the next. Clone them once, into the folder the live test uses as well (Git ignores it):

   ```sh
   git clone --depth 1 https://github.com/vanillabp-blueprints/blueprints.git $WS/business-cockpit-ui/e2e/live/blueprints
   ```

   Then start one application (this terminal stays busy). The arguments move the application to port 8090 and point it at this cockpit:

   ```sh
   APPLICATION=cockpit-user-task-application   # or cockpit-workflow-details-application, or cockpit-header-extension-application
   cd $WS/business-cockpit-ui/e2e/live/blueprints/blueprints-cockpit/$APPLICATION/springboot
   mvn -B spring-boot:run \
     -Dspring-boot.run.arguments="--server.port=8090 --vanillabp.cockpit.rest.base-url=http://localhost:8080 --vanillabp.cockpit.rest.authentication.username=bpms-api --vanillabp.cockpit.rest.authentication.password=local-bpms-api-password --vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://localhost:8090/loan-approval --loan-approval.cockpit.base-url=http://localhost:8080"
   ```

   When the log says `Started Application`, start a loan approval in another terminal; the answer is the id of the case. Start a few, with other amounts:

   ```sh
   curl "http://localhost:8090/loan-approval/api/loan-requests/start?amount=5000"
   curl "http://localhost:8090/loan-approval/api/loan-requests/start?amount=7000"
   ```

   - `cockpit-user-task-application`: the lists show the user tasks "Assess risk" and, after you complete it, "Check documents". Open a task, claim it, fill in the form, and complete it.
   - `cockpit-workflow-details-application`: the case list has the columns Applicant and Status, and the page of a case shows its open task, its data and the action "Withdraw loan request".
   - `cockpit-header-extension-application`: log in as `officer`; the header shows "Request a loan". `clerk` does not see the button. The start form starts a case.

   The cockpit keeps what the applications reported, so the lists stay filled after you stop an application.

8. Stop everything. Press `Ctrl+C` in the terminals of the backend and of the application, then:

   ```sh
   docker rm -f business-cockpit-ui
   (cd $WS/business-cockpit-ui && docker compose down -v)
   cd $WS/business-cockpit-backend
   docker compose down
   ```

   To start again with empty data, throw the database and Keycloak away: `docker compose down -v` instead of `docker compose down`, then start with step 3.

For hot reload of the user interface instead of the nginx image, see
[Developing the user interface](#developing-the-user-interface). To publish the npm packages into a
local registry, see [the `README.md` of the UI repository](../business-cockpit-ui/README.md#publish-a-snapshot-on-one-machine).
The end-to-end tests have their own commands, see the same `README.md`; the overview of what was built
is [`HANDOVER.md`](../business-cockpit-ui/HANDOVER.md).

## Starting it

1. `docker compose up` starts MongoDB as a single-node replica set with the database and the user
   `business-cockpit`, and Mailpit (web interface on http://localhost:8025).
2. Start the application with the profile `local`:
   `mvn spring-boot:run -Dspring-boot.run.profiles=local`

The local users are in [Test users and groups](#test-users-and-groups). Stop the services with
`docker compose down`; add `-v` to throw the database away.

The values in `application-local.yaml` (client secrets, JWT key, BPMS API user, user of operations)
are for a developer's machine only.

## Environment of a deployment

| Variable | What it is |
|---|---|
| `MONGODB_URI` | the address of MongoDB, with its user |
| `COCKPIT_URI` | the address of the cockpit, for the links in the mails |
| `COCKPIT_JWT_KEY` | the key which signs the login cookie, `openssl rand -base64 32` |
| `BPMS_API_USERNAME`, `BPMS_API_PASSWORD` | the user the workflow modules report with |
| `ACTUATOR_USERNAME`, `ACTUATOR_PASSWORD` | the user of operations, see [Health and operations](#health-and-operations) |
| `OIDC_ISSUER_URI`, `OIDC_CLIENT_SECRET` | the provider of the login |
| `KEYCLOAK_URL`, `KEYCLOAK_DIRECTORY_SECRET` | the Keycloak the cockpit reads the users and groups from |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM` | the mail server; the port is 25 and the sender `cockpit@acme.example` when they are not set |
| `USER_INTERFACE_URI` | the address of the nginx image of the user interface |

## Health and operations

- `/actuator/health/liveness` and `/actuator/health/readiness` answer without a login. Give them to
  the platform as its probes. Readiness is down while MongoDB does not answer. Liveness is not,
  because a restart does not bring a database back.
- `/actuator/health` is the sum of all checks and shows no details. The mail server is not part of
  it: without it the notifications wait, and everything else works.
- `DELETE /actuator/userdirectorycache` makes the cockpit read users and groups from Keycloak again,
  for example after somebody lost a group. It asks for the user of operations with HTTP basic.
  Without it a change counts from the next day on.

Every other path below `/actuator/` is refused. A user of the cockpit gets none of these endpoints
except the health.

## Behind an ingress

`application.yaml` sets neither of these two keys, because both depend on the addresses of your
ingress.

- `server.forward-headers-strategy`, `native` or `framework`, makes the cockpit build its own
  addresses, such as the redirect of the login, from the `X-Forwarded-*` headers of the ingress. On
  Kubernetes Spring Boot chooses `native` by itself. With `native`, set
  `server.tomcat.remoteip.internal-proxies` to the addresses of the ingress only. By default Tomcat
  trusts every private network, on Kubernetes usually every pod.
- `spring.cloud.gateway.server.webmvc.trusted-proxies` decides whether a workflow module below
  `/wm/<id>/` gets these headers. Without it, it gets none. The value is a regular expression for the
  addresses of the ingress only, for example `10\.0\.0\.5|10\.0\.0\.6`. Never set it to `.*`: then
  any client could send `X-Forwarded-Prefix: /wm/other-module` and pass for another module. A
  workflow module never derives its id from `X-Forwarded-Prefix`. It knows its own id.

The wiki page
[Connecting a workflow module](https://github.com/vanillabp/business-cockpit/wiki/Connecting-a-workflow-module)
says what a module receives in each case.

## The order of the builds

1. The cockpit release of VanillaBP. This application is built on its library, and the user interface
   on the OpenAPI files in its jars.
2. The user interface, with npm. It also publishes the types jar for the workflow modules, see
   [the `README.md` of the UI repository](../business-cockpit-ui/README.md#the-order-of-a-release).
3. This repository, with `mvn verify`. The tests need Docker.

This build takes nothing from the user interface. The nginx image serves it, and the backend passes
every path it does not know to the address in `USER_INTERFACE_URI`. So a new version of the user
interface is a new version of that image, and this application stays as it is.

## Developing the user interface

The backend passes every path it does not answer itself to the user interface. In a deployment that
is the nginx image. For a developer of the user interface it is the dev server:

1. Start the application with the profiles `local,ui-dev-server`:
   `mvn spring-boot:run -Dspring-boot.run.profiles=local,ui-dev-server`
2. Run `npm run dev` in the UI repository. The dev server listens on `http://127.0.0.1:5173`, the
   address in `application-ui-dev-server.yaml`.
3. Open the address of the backend, http://localhost:8080, not the one of the dev server.

## Test users and groups

`keycloak/realm.json` holds the users for local use. The password of each is the name of the user.
The simulator of the UI repository has the same users with the same groups, and a test there compares
both.

| User | Groups | Known to |
|---|---|---|
| `clerk` | `clerks` | the cockpit |
| `officer` | `LOAN_OFFICERS` | the cockpit, for the header blueprint |
| `visitor` | none | the cockpit |
| `jane` | `RISK_ASSESSMENT`, `LOAN_OFFICERS`, `LOAN_APPROVAL` | the blueprints |
| `joe` | `ADMIN` | the blueprints |
| `mary` | `LOAN_APPROVAL_USERS` | the blueprints |
| `john` | `ADMIN`, `RISK_ASSESSMENT`, `CUSTOMER_SERVICE` | the blueprints; the loan service, which gives him no group |
| `alice`, `erin` | `LOAN_APPROVAL_REQUEST_LOAN`, `LOAN_APPROVAL_CALL_CUSTOMER`, `ADVISORS` | the blueprints and the loan service |
| `lea` | `LOAN_APPROVAL_CHANGE_ADVISOR`, `TEAM_LEADS` | the blueprints and the loan service |
| `bob` | `LOAN_APPROVAL_ASSESS_RISK`, `RISK_TEAM` | the blueprints and the loan service |
| `carol` | `LOAN_APPROVAL_ASSESS_RISK`, `LOAN_APPROVAL_APPROVE_LOAN`, `RISK_TEAM`, `APPROVERS` | the blueprints and the loan service |
| `dave` | `LOAN_APPROVAL_APPROVE_LOAN`, `APPROVERS` | the blueprints and the loan service |
| `frank` | `BACK_OFFICE` | the loan service |
| `grace` | `RISK_MANAGERS` | the loan service |

A user whom several applications know has the groups of all of them, because all of them report to
this one cockpit. What each user sees of the loan service is in
[`showcase-package/README.md`](../showcase-package/README.md#log-in-to-the-cockpit).

The groups of a user decide which user tasks and cases the user sees. So further test users with
other groups belong there, too: add the user with its `groups` and a password, and add the same user
to the simulator. Keycloak reads the file only when it imports the realm, on its first start. To
import it again, run `docker compose down` and start again with `docker compose up`, because
`start-dev --import-realm` skips a realm which exists already.
