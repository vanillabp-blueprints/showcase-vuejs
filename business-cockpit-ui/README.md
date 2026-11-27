# Business Cockpit of acme, user interface

This repository holds the user interface of the Business Cockpit (Vue 3.5, Vuetify 4.3), the types,
the module kit, the module host, the theme, the dev shells for workflow module parts, and the
simulator the end-to-end tests run against. It needs Node.js 24 or newer and no Java.

To run the whole cockpit and try it by hand, see the section "Trying it by hand" of the [`README.md` of the workspace](../README.md#trying-it-by-hand). What was built, which defaults were taken and what comes next is in [`HANDOVER.md`](HANDOVER.md).

## Build and test

- `npm ci` installs the packages.
- `npm run build` fetches the OpenAPI files, generates the clients, builds every package and the jars.
- `npm test` runs the unit tests of the scripts, the user interface and the simulator.

## Publish

`npm run publish:jars` uploads the jars (the UI jar, the OpenAPI and types jars) into a Maven repository:
`MAVEN_REPOSITORY_URL`, `MAVEN_REPOSITORY_USERNAME` and `MAVEN_REPOSITORY_PASSWORD` name it (no user means
no credentials). `npm run local:maven-repository` starts a small one on `http://127.0.0.1:8082/` for a
developer's machine. The npm packages of the types library and the module kit are published with
`npm publish --workspace <package>` after `npm run set-version`.

The backend repository `business-cockpit-backend` takes the UI jar as a dependency, so build this
repository first.

## Developing against the backend

1. Start the backend repository as its `README.md` says, with the profile `ui-dev-server` added to
   `local`. The backend then passes every path it does not know to the dev server.
2. Run `npm run dev`. The dev server of `packages/ui` listens on `127.0.0.1:5173` at the base
   path `/`. It refuses to start when that port is taken, because the backend names this address.
3. Open the address of the backend, for example `http://localhost:8080`, never the one of the dev
   server, and log in. The login, the cookie and the paths are then the same as in production.

The hot reload connects to port 5173 directly, because the gateway of the backend forwards no
WebSocket. When the browser does not reach that port, for example in a remote container, reload the
page by hand after a change.

## The nginx image

The image serves the files of `packages/ui/dist` and gives `index.html` to every unknown path. Build the
user interface first, then run it where the backend finds it (`user-interface.uri`, port 8081 locally):

    npm run build --workspace packages/ui
    docker build -t business-cockpit-ui -f docker/Dockerfile .
    docker run --rm -p 8081:80 business-cockpit-ui

Open the address of the backend, not the one of the image.

## End-to-end tests

- `npx playwright test` runs the suite against the simulator in `e2e/simulator`; it starts the dev
  servers it needs. Install the browsers once with `npx playwright install`.
- `BC_LIVE=1 npx playwright test --project live` runs the conformance test of the module kit against the real
  backend. It needs Docker, Java 25 and the built backend (`mvn verify` in `business-cockpit-backend`, with the
  `-Dbc-types.local` property its README names). The test starts `docker compose`, the backend with the profile
  `local`, the nginx image and `e2e/conformance/dist/serve.mjs`, registers the modules at the BPMS API, logs in
  as `clerk` at Keycloak and stops everything afterwards. The conformance modules are built by the project
  `conformance` once (`npx playwright test --project conformance`).
