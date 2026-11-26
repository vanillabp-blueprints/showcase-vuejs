# Business Cockpit of acme, user interface

This repository holds the user interface of the Business Cockpit (Vue 3.5, Vuetify 4.3), the types,
the module kit, the module host, the theme, the dev shells for workflow module parts, and the
simulator the end-to-end tests run against. It needs Node.js 24 or newer and no Java.

## Build and test

- `npm ci` installs the packages.
- `npm run build` fetches the OpenAPI files, generates the clients, builds every package and the jars.
- `npm test` runs the unit tests of the scripts, the user interface and the simulator.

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
