# Business Cockpit backend

The application of the Business Cockpit on the `business-cockpit` library, in two modules: `types`
and `application`.

1. [Try it by hand](#try-it-by-hand)<br>
   Run the whole cockpit with its user interface and demo data, step by step.
2. [Starting it](#starting-it)<br>
   Start MongoDB, Mailpit and the application on a developer's machine.
3. [Environment of a deployment](#environment-of-a-deployment)<br>
   The environment variables a deployment sets.
4. [The types jar and the order of the builds](#the-types-jar-and-the-order-of-the-builds)<br>
   What the types jar holds, and why the builds follow each other.
5. [Developing the user interface](#developing-the-user-interface)<br>
   Let the backend pass the user interface to the dev server.
6. [Test users and groups](#test-users-and-groups)<br>
   Where test users with their groups go, and how Keycloak reads them again.
7. [A new user interface](#a-new-user-interface)<br>
   How the application takes a new version of the user interface.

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

2. Build the backend (once, and after every change of it). The property names the built types library of the user interface:

   ```sh
   cd $WS/business-cockpit-backend
   mvn -B install -DskipTests -Dbc-types.local=$WS/business-cockpit-ui/packages/bc-types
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
   mvn -B spring-boot:run -pl application -Dspring-boot.run.profiles=local
   ```

6. Open http://localhost:8080 and log in. Outside the dev container, open `http://localhost:<8080 + HOST_PORTOFFSET>` instead (38080 with the offset 30000); the services listen on 0.0.0.0, and Keycloak is at `<8180 + offset>`, Mailpit at `<8025 + offset>`. Always use this address, never the one of the nginx image. The password of every user equals its name:

   | User | Groups | What the user sees |
   |---|---|---|
   | `clerk` | `clerks` | the tasks and cases of every module without an access group |
   | `officer` | `LOAN_OFFICERS` | the same, and the button "Request a loan" of the header blueprint |
   | `visitor` | none | nothing |

   The loan service of `showcase-package` has [users of its own](../showcase-package/README.md#log-in-to-the-cockpit).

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

   To start again with empty data, throw the database and Keycloak away: `docker compose down -v` instead of `docker compose down`, then start with step 3. A clean run of all checks is `sh business-cockpit-ui/plan/checks/S77.sh`; it starts and stops the whole stack itself.

For hot reload of the user interface instead of the nginx image, see
[Developing the user interface](#developing-the-user-interface). To publish the npm packages into a
local registry, see [the `README.md` of the UI repository](../business-cockpit-ui/README.md#the-npm-packages-into-a-local-verdaccio).
The end-to-end tests have their own commands, see the same `README.md`; the overview of what was built
is [`HANDOVER.md`](../business-cockpit-ui/HANDOVER.md).

## Starting it

1. `docker compose up` starts MongoDB as a single-node replica set with the database and the user
   `business-cockpit`, and Mailpit (web interface on http://localhost:8025).
2. Start the application with the profile `local`:
   `mvn spring-boot:run -pl application -Dspring-boot.run.profiles=local`

Local users of the realm `business-cockpit` (password equals the name): `clerk` in the group `clerks`,
and `visitor` in no group, who sees nothing. Stop the services with `docker compose down`; add `-v` to
throw the database away.

The values in `application-local.yaml` (client secret, JWT key, BPMS API user) are for a developer's
machine only.

## Environment of a deployment

`MONGODB_URI`, `COCKPIT_URI`, `COCKPIT_JWT_KEY` (`openssl rand -base64 32`), `BPMS_API_USERNAME`,
`BPMS_API_PASSWORD`, `OIDC_ISSUER_URI`, `OIDC_CLIENT_SECRET`, `MAIL_HOST` (and `MAIL_PORT`,
`MAIL_FROM`) and `USER_INTERFACE_URI`, the address of the nginx image of the user interface.

## The types jar and the order of the builds

The module `types` builds the types jar, `business-cockpit-ui-types`, with the class `UiUriTypes`:
one constant for each entry of `ui-uri-types.json` of the types library `@acme/bc-types` of the user
interface, in the version `ui.version` (`pom.xml`). A workflow module takes this jar so that it does
not type `"ES_MODULES"` or `"EXTERNAL"`. `application` takes the UI jar of the same version.

The builds follow each other, and the reasons are these:

- The user interface needs the OpenAPI files from the jars of the cockpit.
- The types jar needs the npm package of the user interface.
- If the types were part of the build of the cockpit, the builds would form a circle: the cockpit
  would need the user interface, which needs the jars of the cockpit. If they were part of the UI
  build, the UI repository, which only needs npm, would need Java.

So a release goes in this order: the cockpit release, then the user interface (npm, publishes the
types library and uploads the UI jar), then this repository (`mvn verify`, the types jar and the
application).

Two ways give the types library to the build:

- A release takes it from the npm registry. `download-maven-plugin` downloads the tarball of
  `ui.version`. Until that version is published the registry answers 404 (its warning
  `Invalid cookie header` before is harmless).
- A build on one machine reads a built checkout of the UI repository (build it first, so the folder
  holds `ui-uri-types.json`): `mvn verify -Dbc-types.local=$(pwd)/../business-cockpit-ui/packages/bc-types`.
  As long as the version is not in the registry, every build needs this property.

## Developing the user interface

The backend passes every path it does not answer itself to the user interface. In a deployment that
is the nginx image. For a developer of the user interface it is the dev server:

1. Start the application with the profiles `local,ui-dev-server`:
   `mvn spring-boot:run -pl application -Dspring-boot.run.profiles=local,ui-dev-server`
2. Run `npm run dev` in the UI repository. The dev server listens on `http://127.0.0.1:5173`, the
   address in `application-ui-dev-server.yaml`.
3. Open the address of the backend, http://localhost:8080, not the one of the dev server.

## Test users and groups

The groups of a user decide which user tasks and cases the user sees. Test users with different groups
therefore belong into `keycloak/realm.json`: add the user with its `groups` and a password. Keycloak
reads the file only when it imports the realm, on the first start with an empty volume. To import it
again, run `docker compose down`, remove the Keycloak container, and start again with `docker compose up`
(`start-dev --import-realm` skips a realm that exists already, so a changed file needs a fresh Keycloak).

## A new user interface

A new version of the user interface is a new value of `ui.version` in `pom.xml`: build the user
interface first, then this repository.
