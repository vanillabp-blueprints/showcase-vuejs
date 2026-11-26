# Business Cockpit backend

The application of the Business Cockpit on the `business-cockpit` library, in two modules: `types`
and `application`.

## Starting it

1. `docker compose up` starts MongoDB as a single-node replica set with the database and the user
   `business-cockpit`, and Mailpit (web interface on http://localhost:8025).
2. Start the application with the profile `local`:
   `mvn spring-boot:run -pl application -Dspring-boot.run.profiles=local`

The values in `application-local.yaml` (client secret, JWT key, BPMS API user) are for a developer's
machine only.

## Environment of a deployment

`MONGODB_URI`, `COCKPIT_URI`, `COCKPIT_JWT_KEY` (`openssl rand -base64 32`), `BPMS_API_USERNAME`,
`BPMS_API_PASSWORD`, `OIDC_ISSUER_URI`, `OIDC_CLIENT_SECRET`, `MAIL_HOST` (and `MAIL_PORT`,
`MAIL_FROM`) and `USER_INTERFACE_URI`, the address of the nginx image of the user interface.

## Developing the user interface

The backend passes every path it does not answer itself to the user interface. In a deployment that
is the nginx image. For a developer of the user interface it is the dev server:

1. Start the application with the profiles `local,ui-dev-server`:
   `mvn spring-boot:run -pl application -Dspring-boot.run.profiles=local,ui-dev-server`
2. Run `npm run dev` in the UI repository. The dev server listens on `http://127.0.0.1:5173`, the
   address in `application-ui-dev-server.yaml`.
3. Open the address of the backend, http://localhost:8080, not the one of the dev server.
