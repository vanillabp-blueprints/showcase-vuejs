# Hand-over of the Business Cockpit

This is the overview of what the skill `business-cockpit-creator` built, written for the person who takes the cockpit over.
How to try it by hand is in the section "Trying it by hand" of the `README.md` in the workspace root.

## The repositories

Both repositories sit in the Git repository of the workspace `/workspaces/showcase-vuejs` (your decision), on the branch `sonnet-2`.

| Folder | What it is |
|---|---|
| `business-cockpit-ui` | One npm workspaces repository: the user interface (`packages/ui`, Vue 3.5, Vuetify 4.3, Vite), the types library, the module kit, the module host, the theme, three dev shells (Vue, React, Angular), the TypeScript simulator, the end-to-end tests (Playwright), the nginx image and the UI jars. It needs Node.js 24 and no Java. |
| `business-cockpit-backend` | A Maven project (Java 25, Spring Boot) with the module `application` (the cockpit on the `business-cockpit` library: list controllers, login at Keycloak, the gateway route to the nginx image, notification mails) and the module `types` (the types jar). `docker-compose.yaml` starts MongoDB, Mailpit and Keycloak. |

The plan of the work is in `business-cockpit-ui/plan/`: one file per story (S01 to S77), `INDEX.md` for the status, `checks/` for one script per story.

## The main answers of the interview

The full list is in `INTERVIEW.md`. These are the answers that shape the cockpit most.

- Vue 3.5 with Vuetify 4.3 and Vite. Workflow modules may use Vue 3.5, React 19 and Angular 20 (zoneless). The theme is the one of the design system `vanillabp/design-system`; dark mode follows the system and the menu has a switch.
- Wording: `Case` (German `Vorgang`, French `Dossier`, Spanish `Caso`). Languages: English (default), German, French, Spanish, with a path for each language.
- Screens: all tasks, my tasks, the case list, the page of a task, the page of a case, and a notifications screen. No dashboard, no sub-lists, no avatars (initials only).
- Hard claiming. 20 rows per page, at most 100,000 entries in a list, live updates. Follow-up on, closed tasks shown. Notes on tasks and cases.
- Extension points: the four minimum ones and `Header`. The `ui-uri-type` values are `ES_MODULES` and `EXTERNAL`.
- Hosting `behind`: the backend passes every unknown path to the nginx image of the user interface.
- Login: OIDC at the Keycloak of the compose file, the login in a cookie. Maven, Java 25, no Kafka, mails through Mailpit. End-to-end tests with Playwright, heap limit 150 MB.

## The result of the checklist

- 375 items are proven by a test, a build step or a check script (`plan/ids.txt`); `sh plan/checks/S76.sh` runs all of them (483 Playwright tests, the unit tests, the module tests, the text check and the backend build).
- 36 items are marked "not chosen" in `CHECKLIST.md`, because an interview answer rules them out: the avatars (PKG-058, BE-021, BE-022, BE-023, BE-029, NAV-023 to NAV-026), the dashboard (NAV-005, NAV-033, BE-030), the hosting `behind` (PKG-003, PKG-004, PKG-005 for `embedded`; PKG-012, PKG-013, PKG-060, AUTH-001 for `in-front`), the sub-lists (NAV-007, NAV-018), the page extension point (NAV-017, EXT-017), the live mode (ACT-014, LIVE-008, LIVE-009), the state markers (TL-027, WL-011), and PKG-038, BE-009, BE-015, BE-026, NAV-008, TL-026, TF-036, COL-014.
- Two items are the wishes of the customer: CUST-001 (the theme switch in the menu) and CUST-002 (the primary filters of the task list).
- Partial proofs, stated openly (the notes of `plan/S76.md` say more):
  - PKG-036 and PKG-037: the download of the types library from the npm registry was never run, because the package is not published; the build uses `-Dbc-types.local`.
  - PKG-011: the local Maven server writes no `maven-metadata.xml`.
  - BE-012: the compose file is validated by the check and was started by hand.
  - BE-018, BE-019, PKG-061: proven by README and file checks, not by running behaviour.
  - LIVE-021 and LIVE-025: no list sends `workflowModuleIds`, so the skipping of events by module has no test; the tests assert that no list sends them.
  - EXT-058 runs only with `BC_LIVE=1`, because it starts the whole stack itself.
- Run against a running cockpit (story S77): see the next section.

## What the run against the running cockpit showed

`BC_LIVE=1 npx playwright test --project live` starts `docker compose` (MongoDB, Mailpit, Keycloak), the backend with the profile `local`, the nginx image and the conformance modules, and then runs these checks against the real BPMS API and the real GUI API:

- EXT-040 and EXT-058: the 19 checks of the conformance test of the VanillaBP module kit (React, Vue and Angular modules) pass in the running cockpit.
- The three blueprint applications of `vanillabp-blueprints/blueprints` (`cockpit-user-task-application`, `cockpit-workflow-details-application`, `cockpit-header-extension-application`) run against the backend, one after the other, because all three register the module `loan-approval`. The user task form loads, claims and completes, and the next task shows the assessment of the first in a column of the module. The case list shows the columns of the module, the case page shows the open task and the data, and its action ends the case. The header button shows to a loan officer only, and its start form starts a case.

Gaps between the simulator and the real cockpit, all fixed in the simulator (the cockpit needed no change):

1. The real BPMS API names the user task by `userTaskId`; `id` is the id of the event. It refuses a report without `userTaskId`, `id` or `title` with 400. The simulator took `id` as the task and accepted anything. It now refuses and keys the task by `userTaskId`, and the conformance setup sends both.
2. The real GUI API answers `GET /workflow-module/{id}` for a module registered after the page loaded, and 404 for a user outside its groups. The simulator knew only the list. It now answers the call.
3. A module with access groups is unknown to a user outside them, but that user still sees the tasks the module reported. The cockpit shows the failure cell of the part ("the parts of the module failed") and no error page. This is the designed behaviour, and it is how the real cockpit behaves; no change.
4. A new user `officer` in the group `LOAN_OFFICERS` is in `keycloak/realm.json`, because the header blueprint shows its button to that group only.

The blueprints depend on snapshots of VanillaBP (`2.0.0-SNAPSHOT`) and of the Business Cockpit (`1.0.0-SNAPSHOT`) from the snapshot repository of Maven Central. The file `e2e/live/maven-settings.xml` names that repository, also for plugins; the build of the blueprints needs it.

## The defaults taken without asking

The questions of the interview were all answered (`plan/DECISIONS.md`); `plan/QUESTIONS.md` is empty. The defaults taken before the answers, which stay:

- The base path of the GUI API is a build-time value (`/gui/api/v1`).
- Keycloak `26.8.2` locally; a second test user `visitor` who sees nothing, and `officer` for the header blueprint.
- The choice of the primary filter is kept once per list under `bc:<list>:primaryFilter` (`bc:all-tasks:primaryFilter`, `bc:my-tasks:primaryFilter`, `bc:cases:primaryFilter`); the theme is kept under `bc:theme` with `system`, `light` or `dark`. The cockpit is a snapshot and was never released, so no value under an older key needs to be moved.
- The GUI API base path is a build-time setting, `VITE_GUI_API_BASE_PATH` (default `/gui/api/v1`); it is never read at run time. My tasks uses `/gui/api/v1/current-user` for its rows and its count.
- The module kit and the types library are written in their own words from the description in the skill (types and contract). No file of `@vanillabp/bc-module-kit` is copied, so the package has a LICENSE (Apache-2.0) and no NOTICE. The kit meets the conformance test of the VanillaBP kit (EXT-040, EXT-058) and `sh plan/checks/S81.sh` compares it with the published package and the repository to prove that no long line is the same.
- Angular 22.3 is used for the test modules (the newest release of each framework, PKG-056), while the Angular dev shell stays at Angular 20 as the interview says.
- The React and Angular dev shells draw plain toasts and a native `<dialog>`; only the Vue dev shell uses the Vuetify snackbar and dialog.
- The Angular dev shell and the Angular compare app are served by `ng serve` of the Angular CLI 20 (component HMR), not by a Vite plugin.
- The row-state tokens (`--bc-row-*`) are own values, because the design system has none.

## Placeholders to replace

These names are fictional because you gave a fictional name. Replace them before anything is published.

| Placeholder | Meaning | Where |
|---|---|---|
| `com.acme` | group of the UI jar `com.acme:business-cockpit-ui:0.1.0-SNAPSHOT` | `business-cockpit-ui/cockpit.json`, `INTERVIEW.md` |
| `com.acme` | group of the backend `com.acme:business-cockpit-backend`, of the types jar `business-cockpit-ui-types`, and the Java package `com.acme.cockpit` (types: `com.acme.cockpit.ui`) | `business-cockpit-backend/pom.xml`, `application/pom.xml`, `types/pom.xml`, every Java file below `application/src` and `types/src` |
| `@acme` | npm scope: `@acme/bc-types`, `bc-module-kit`, `bc-module-host`, `bc-theme`, `bc-dev-shell-vue`, `bc-dev-shell-react`, `bc-dev-shell-angular` | the `package.json` of every package, the imports in their sources and tests, `scripts/*.test.mjs`, `business-cockpit-backend/types/pom.xml`, `business-cockpit-backend/README.md` |
| `acme` | the name in the titles, for example `Business Cockpit of acme` | `README.md` of the UI, the test users' mail addresses `@acme.example` in `keycloak/realm.json` |

## Version of the Cockpit library

The cockpit library is `io.vanillabp.businesscockpit` version `0.9.0-SNAPSHOT`, taken from the snapshot repository, because `1.0.0` is not released (the latest release is 0.4.3). When 1.0.0 is released, change the version in `business-cockpit-ui/cockpit.json` and in `business-cockpit-backend/pom.xml`, and drop the snapshot repository (BE-024).

## What is not available yet, or could not be finished

- Cell rendering by workflow modules (`Q-CELL-RENDERING`): you wished that modules draw their cells themselves. The skill does not generate this yet, so it is recorded only. It is a wish for later; modules bring columns whose values the cockpit draws.
- The download of the types library from npm and the publishing of the jars and packages were not run (nothing is published, there is no company repository).
- The full end-to-end suite and the live test are slow and measure heap and frames; run them on a quiet machine.
- Nothing else of the checklist was left out.

## Next steps

Tell me which of these you want; I did none of them.

1. A build pipeline (CI pipeline) for both repositories, in the CI your organisation uses: build, unit tests, end-to-end tests, the nginx image and the jars.
2. A coverage report over the unit tests and the end-to-end tests, with a limit the build checks.
3. Publishing the UI jar, the types jar and the npm packages to the repositories of `Q-MAVEN-REPOSITORY` and `Q-NPM-SCOPE` (the scripts exist: `npm run publish:jars`, `npm publish --workspace <package>`).
4. Updating the dependencies automatically, with Renovate or Dependabot (`renovate.json` exists and is tested; it needs to be switched on in your repository host).
5. Replacing the placeholders `com.acme` and `@acme`, and the version `0.9.0-SNAPSHOT` once 1.0.0 is out.
