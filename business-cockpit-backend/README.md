# Business Cockpit backend

The application of the Business Cockpit on the `business-cockpit` library, in two modules: `types`
and `application`.

To run the whole cockpit with the user interface and demo data from the blueprint applications, see the section "Trying it by hand" of the [`README.md` of the workspace](../README.md#trying-it-by-hand).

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
