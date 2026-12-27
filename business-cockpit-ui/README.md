# Business Cockpit of acme, user interface

This repository holds the user interface of the Business Cockpit (Vue 3.5, Vuetify 4.3), the types,
the module kit, the module host, the theme, the dev shells for workflow module parts, and the
simulator the end-to-end tests run against. It needs Node.js 24 or newer and no Java.

What was built, which defaults were taken and what comes next is in [`HANDOVER.md`](HANDOVER.md).

1. [Try it by hand](#try-it-by-hand)<br>
   Where the steps to run the whole cockpit are.
2. [Build and test](#build-and-test)<br>
   The npm commands which install, build and test everything.
3. [Publish](#publish)<br>
   Upload the jars and publish the npm packages, also into a local Verdaccio.
4. [Developing against the backend](#developing-against-the-backend)<br>
   Run the dev server behind a running backend.
5. [The nginx image](#the-nginx-image)<br>
   Build and start the image which serves the user interface.
6. [End-to-end tests](#end-to-end-tests)<br>
   Run the browser tests against the simulator or the whole stack.

## Try it by hand

The steps to run the whole cockpit are in the section
["Try it by hand" of the backend `README.md`](../business-cockpit-backend/README.md#try-it-by-hand).
They build this repository (`npm ci`, `npm run build`) and run [the nginx image](#the-nginx-image).

## Build and test

- `npm ci` installs the packages.
- `npm run build` fetches the OpenAPI files, generates the clients, builds every package and the jars.
- `npm test` runs the unit tests of the scripts, the user interface and the simulator. It needs the build. Two tests
  compare `CHECKLIST.md` with the reference of the skill `business-cockpit-creator`. They run when `BC_SKILLS` names a
  checkout of [vanillabp/skills](https://github.com/vanillabp/skills), at the commit in `scripts/behindTheReference.json`.
  That file also lists what this cockpit is behind on.

## Publish

`npm run publish:jars` uploads the jars (the UI jar, the OpenAPI and types jars) into a Maven repository:
`MAVEN_REPOSITORY_URL`, `MAVEN_REPOSITORY_USERNAME` and `MAVEN_REPOSITORY_PASSWORD` name it (no user means
no credentials). `npm run local:maven-repository` starts a small one on `http://127.0.0.1:8082/` for a
developer's machine.

### The npm packages, into a local Verdaccio

The npm packages (`@acme/bc-types`, `bc-module-kit`, `bc-module-host`, `bc-theme` and the three dev shells)
are published into a local registry, a Verdaccio. `@acme/bc-ui` is private and is never published. Nothing goes to npmjs.org.

1. `cp -n .npmrc.example .npmrc`. The file holds `@acme:registry=http://localhost:4873/` and the line
   `//localhost:4873/:_authToken=fake` as a comment; Git ignores `.npmrc`. Verdaccio 7 answers 401 to every request,
   reads included, that carries a token it did not issue, so the `fake` line stays off. The publish script logs in
   as `admin` (password `admin`) and uses the token Verdaccio gives it. For the same reason a token line for
   `//localhost:4873/` in your user `~/.npmrc` makes every install from the registry fail with E401.
2. `docker compose up -d` starts Verdaccio (`docker-compose.yaml`; `docker/verdaccio/Dockerfile` adds the plugin `verdaccio-auth-memory` to
   `verdaccio/verdaccio:7.1.0`; config in `docker/verdaccio/config.yaml`) on port 4873. Wait until `curl -sf http://localhost:4873/-/ping` answers.
   The storage is a named volume, so `docker compose down -v` empties the registry.
3. `npm run build`, then `npm run publish:npm`. The script publishes every public workspace package in
   dependency order, with the versions as they are (`NPM_REGISTRY_URL` names another registry).
4. A project that installs them has the two lines of `.npmrc.example` in its own `.npmrc`. Packages that are
   not `@acme` or `@vanillabp` come through from npmjs.org.

The registry keeps a published version for good: publishing the same version again fails with a message that names the way out.
Bump the version (`npm run set-version <version>`), or remove the versions with `npm run unpublish:npm`
(`npm unpublish <name>@<version> --registry http://localhost:4873`), or empty the registry with `docker compose down -v`.

Inside the dev container, port 4873 is not forwarded to the host yet. When the devcontainer publishes it
(`-p 34873:4873` in the `runArgs` of `.devcontainer/devcontainer.json`), the registry is reachable from outside at
4873 + `$HOST_PORTOFFSET`, for example `http://localhost:34873` with the offset 30000. Publishing to npmjs.org stays an offered next step (`HANDOVER.md`).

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

- `npm run prepare:browser-tests` builds the test modules the browser tests load, and the conformance test of the
  module kit. Run it after `npm run build`, and again after a change of a test module.
- `npx playwright test` runs the suite against the simulator in `e2e/simulator`; it starts the dev
  servers it needs. Install the browsers once with `npx playwright install`.
- `BC_LIVE=1 npx playwright test --project live` runs the conformance test of the module kit against the real
  backend. It needs Docker, Java 25 and the built backend (`mvn verify` in `business-cockpit-backend`, with the
  `-Dbc-types.local` property its README names). The test starts `docker compose`, the backend with the profile
  `local`, the nginx image and `e2e/conformance/dist/serve.mjs`, registers the modules at the BPMS API, logs in
  as `clerk` at Keycloak and stops everything afterwards.
