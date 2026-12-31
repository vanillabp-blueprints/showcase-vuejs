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
   Which script publishes the npm packages and the jars, and where they go.
4. [Publish a snapshot on one machine](#publish-a-snapshot-on-one-machine)<br>
   The local npm registry, and how a workflow module installs from it.
5. [The order of a release](#the-order-of-a-release)<br>
   What is released after what, and why the types jar is built here.
6. [Developing against the backend](#developing-against-the-backend)<br>
   Run the dev server behind a running backend.
7. [The nginx image](#the-nginx-image)<br>
   Build and start the image which serves the user interface.
8. [End-to-end tests](#end-to-end-tests)<br>
   Run the browser tests against the simulator or the whole stack.

## Try it by hand

The steps to run the whole cockpit are in the section
["Try it by hand" of the backend `README.md`](../business-cockpit-backend/README.md#try-it-by-hand).
They build this repository (`npm ci`, `npm run build`) and run [the nginx image](#the-nginx-image).

## Build and test

- `npm ci` installs the packages.
- `npm run build` fetches the OpenAPI files, generates the clients, builds every package and the jars.
- `npm test` runs the unit tests of the scripts, the user interface and the simulator. It needs the build. Two tests
  compare `CHECKLIST.md` with the reference of the skill `business-cockpit-creator`. They run when `BC_REFERENCE` names
  a copy of it. `scripts/behindTheReference.json` says from which commit of
  [vanillabp/skills](https://github.com/vanillabp/skills), and lists what this cockpit is behind on.

## Publish

The version is the one of the root `package.json`, the same for every package and both jars. Between
two releases it is a snapshot such as `0.1.0-SNAPSHOT`. `npm run set-version <version>` changes it
everywhere.

| Script | What it does |
|---|---|
| `npm run publish:snapshot` | builds, publishes the npm packages as the next snapshot (`0.1.0-SNAPSHOT.0`, then `.1`, and so on) with the dist-tag `snapshot`, and installs the types jar as `0.1.0-SNAPSHOT` into the local Maven repository, `~/.m2/repository`. It changes no file here |
| `npm run publish:release` | builds and publishes the npm packages with the version as it is. A release gets the dist-tag `latest`, a version such as `0.1.0-snapshot.7` gets `next` |
| `npm run publish:jars` | uploads the UI jar and the types jar of a release into a Maven repository. It never uploads a snapshot and never overwrites a release |

The npm packages are the types, the module kit, the module host, the theme and the three dev shells.
They go to the registry which `.npmrc` names for `@acme`, today the local one. The user interface
itself is private and leaves this repository as the nginx image and the UI jar.

The two npm scripts build first. `npm run publish:jars` takes what the last `npm run build` made.
`MAVEN_REPOSITORY_URL`, `MAVEN_REPOSITORY_USERNAME` and `MAVEN_REPOSITORY_PASSWORD` tell it where to
upload. Without a user name it sends no credentials. `npm run local:maven-repository` starts a small
Maven repository on `http://127.0.0.1:8082/`, to try it out.

## Publish a snapshot on one machine

1. `docker compose up -d` starts the local npm registry, a Verdaccio, on port 4873.
2. `npm ci` and `npm run publish:snapshot`. The packages are now in the local registry, the types jar
   in the local Maven repository.
3. A workflow module on the same machine needs the line `@acme:registry=http://localhost:4873/` in
   its own `.npmrc`. It installs `@acme/bc-module-kit@snapshot`, or names the range
   `">=0.1.0-SNAPSHOT <0.1.1"`. Every other package comes from npmjs.org as before.
4. After the next `npm run publish:snapshot`, `npm ci` and `npm install` still give the workflow module
   the snapshot which stands in its lock file. `npm update` with the names of all its `@acme` packages
   takes the newest one, also the ones it has only through another package. How the loan service does
   it is in [its `README.md`](../showcase-package/README.md#start-the-cockpit-and-its-stack).

Anybody may publish to this registry without a login. So `docker-compose.yaml` opens it on
`127.0.0.1` only, and nobody else in the network reaches it. Keep it that way: a higher snapshot from
somebody else would run on your machine with the next install. The
token in `.npmrc` is no secret. It is there because npm publishes nothing without one. A published
snapshot stays, and nobody can remove it. `docker compose down -v` empties the whole registry, and the
next snapshot has the counter 0 again.

In a dev container with a Docker of its own, everything above works as it stands, because the
registry and npm run in the same container. To reach the registry from the machine outside, forward
the port 4873 in your editor (`forwardPorts` in `devcontainer.json`). Publishing it with `-p` in
`runArgs` does not help, because that does not lead to `127.0.0.1` in the container. If your dev
container uses the Docker of the machine outside, `localhost` in the container is not the machine.
Then start the registry and run the npm commands outside.

## The order of a release

1. The cockpit of VanillaBP. Its jars carry the OpenAPI files this repository generates its clients
   from.
2. The user interface, this repository: `npm run set-version 1.0.0`, commit and tag, then
   `npm run publish:release` for the npm packages and `npm run publish:jars` for the UI jar and the
   types jar. Then `npm run set-version 1.0.1-SNAPSHOT`, and commit again.
3. The backend and the workflow modules. The workflow modules take the types jar and the module kit.
   Neither waits for the other.

The types jar holds the values of `ui-uri-type` as Java constants, in the class
`com.acme.cockpit.ui.UiUriTypes`, so a workflow module does not have to type them. It is built here
because the user interface decides which values exist: `packages/bc-types/ui-uri-types.json`, the
TypeScript constants and the Java class change in one commit and have one version. `jars/` writes the
class file itself, so no Java is needed.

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
  backend. It needs Docker, Java 25 and the built backend (`mvn verify` in `business-cockpit-backend`). The test starts `docker compose`, the backend with the profile
  `local`, the nginx image and `e2e/conformance/dist/serve.mjs`, registers the modules at the BPMS API, logs in
  as `clerk` at Keycloak and stops everything afterwards.
