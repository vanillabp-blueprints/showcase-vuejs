# Questions

Every entry waits for an answer and keeps the default named in it until then. An answer that differs from the default becomes a story.

## GUI API and the clients

### Q-DRAFT-BASE-PATH

Shall the base path of the GUI API be a build-time or a run-time value?

Story: S02
Default taken: build-time, the Vite variable `VITE_GUI_API_BASE_PATH`, default `/gui/api/v1`. A run-time value (for example from `index.html`) can replace it later in `guiApiBasePath.ts` alone.
Answer: open

### Q-DRAFT-MY-TASKS-BASE-PATH

Which call counts My tasks?

Story: S10
Default taken: the base path `/gui/api/v1/current-user` (client `clientOfMyTasks` in guiApiClients.ts). The other way is the base path `/gui/api/v1` with a filter on `assignee.id`; only counts.ts changes then.
Answer: open

## Local services and test users

### Q-DRAFT-KEYCLOAK-VERSION

Which Keycloak image runs locally and in the tests?

Story: S06
Default taken: `quay.io/keycloak/keycloak:26.0.7`, named in docker-compose.yaml and in the login test. Change both together.
Answer: open

### Q-DRAFT-TEST-USER-VISITOR

Which second user of the local realm proves that a user in no group sees nothing?

Story: S16
Default taken: `visitor` with password `visitor`, no group, in `keycloak/realm.json`. It is for local use only, like `clerk`.
Answer: open

### Q-DRAFT-DEV-SHELL-USER

Which call chooses the user below `/dev-shell/user/**` of the simulator?

Story: S03
Default taken: `PUT /dev-shell/user/{id}?groups=a,b` (POST works too). The dev shell simulator of VanillaBP is the original; the simulator adapts once a dev shell story needs the exact call.
Answer: open

### Q-DRAFT-SIMULATOR-USERS

Which users and groups does the TypeScript simulator offer the dev shell?

Story: S69
Default taken: `john` (ADMIN, RISK_ASSESSMENT), `jane` (RISK_ASSESSMENT), `joe` (ADMIN), as in the dev shell simulator of VanillaBP; the JWT secret is plain text in `e2e/simulator/src/simulator.ts`. `createSimulator(users)` takes other users.
Answer: open

## Lists, settings and theme

### Q-DRAFT-PRIMARY-FILTER-PER-LIST

Is the primary filter last chosen kept once, or once per list?

Story: S17
Default taken: once per list, `bc:primaryFilter:all-tasks` and `bc:primaryFilter:my-tasks`. One shared key changes only `primaryFilterSettingKeyOf` in primaryFilters.ts.
Answer: open

### Q-DRAFT-THEME-SETTING

Which key keeps the choice of the theme?

Story: S75
Default taken: `bc:theme` with the value `system`, `light` or `dark`; no value means system. The choice sets `data-theme` on the root element (not set for system) and the Vuetify theme.
Answer: open

### Q-DRAFT-THEME-ROW-TOKENS

Which values have the row-state tokens `--bc-row-*` of the theme?

Story: S32, S75
Default taken: the design system has no row tokens, so green, amber, red and grey stay own values, light and dark (dark for the system setting and for the explicit choice); the user interface still uses the Vuetify colours for its rows. A later story that restyles rows switches to these tokens.
Answer: open

## Module kit and test modules

### Q-DRAFT-KIT-FROM-VANILLABP

May the module kit start as an adaptation of the VanillaBP kit source?

Story: S32
Default taken: yes, the files are taken from `@vanillabp/bc-module-kit` 0.1.0-snapshot.6 (Apache-2.0, LICENSE and NOTICE kept) and renamed to `@acme`; the skill asks for an own writing. Later stories extend them with the cockpit's own parts.
Answer: open

### Q-DRAFT-ANGULAR-NEWEST

Which Angular release do the test modules use, Angular 20 of Q-MODULE-FRAMEWORKS or the newest?

Story: S34
Default taken: the newest (22.3.0), because PKG-056 asks for the newest release of each framework whatever the interview says. The dev shells and the interview answer stay at Angular 20 (zoneless).
Answer: open

## Dev shells

### Q-DRAFT-DEV-SHELL-REPORT-IN-PROCESS

How does a test put user tasks and cases into the TypeScript simulator?

Story: S67
Default taken: in process, `simulator.reportUserTask(...)` and `reportWorkflow(...)`, called by the small script `packages/bc-dev-shell-vue/test-app/simulator.ts`. The BPMS API of the simulator (`/bpms/api/v1_1`) still takes only the registration of a module; a later story that needs a module's reports through HTTP adds them.
Answer: open

### Q-DRAFT-DEV-SHELL-VUE-NO-SFC

Is the Vue dev shell written in single file components?

Story: S67
Default taken: no, TypeScript with render functions, so `tsc` builds the published package without the Vue compiler. The package is used from its source in the tests (Vite alias); the test module's own components are `.vue` files.
Answer: open

### Q-DRAFT-DEV-SHELL-ACTIONS

What does the dev shell do for a request it cannot answer?

Story: S68
Default taken: claim, unclaim, assign and unassign show an info toast and resolve; any other unknown action (the page bus until it is built) is refused with `UNKNOWN_ACTION` naming the action, and a warning toast shows the same text. A different choice changes `shellActions.ts` alone.
Answer: open

### Q-DRAFT-ANGULAR-DEV-SERVER

Which Vite plugin compiles Angular in the dev server of the Angular dev shell, so that the dev server swaps a component while typing?

Story: S71d
Default taken: `@analogjs/vite-plugin-angular` 2.9.8 with `liveReload: true` (AOT compile, Angular's component HMR), on Vite 8 and Angular 20.3. The newest Analog (3.0.0) was less than two weeks old. The shell source is compiled in `full` mode by the test app (alias to `src/index.ts`), the published `dist` is built by `ngc` in `partial` mode. Another plugin or `ng serve` changes `test-app/vite.config.ts` only.
Answer: open

### Q-DRAFT-DEV-SHELL-OVERLAYS-REACT-ANGULAR

DS-027 asks for toasts and dialogs from the design library (Vuetify 4.3). Vuetify is a Vue library: what do the dev shells of React and Angular use?

Story: S71c
Default taken: they draw toasts as plain elements and the dialog as a native modal `<dialog>` (the page below it takes no clicks), styled with the theme tokens, as S71b and S71d did for the header. Only the Vue shell uses Vuetify components. A later story may restyle them to look like Vuetify's snackbar and dialog.
Answer: open

## Hand-over and release

### Q-DRAFT-PLACEHOLDERS

Which real names replace the placeholders `com.acme` (Maven group and Java package) and `@acme` (npm scope)?

Story: S77
Default taken: the placeholders stay. HANDOVER.md lists every file that holds them.
Answer: open

### Q-DRAFT-COCKPIT-VERSION

May the cockpit library move to 1.0.0 as soon as it is released?

Story: S77
Default taken: `0.9.0-SNAPSHOT` stays, because 1.0.0 is not released (the latest release is 0.4.3). Moving is one change in `cockpit.json` and `pom.xml` plus dropping the snapshot repository (BE-024).
Answer: open

### Q-DRAFT-MAVEN-NPM-REPOSITORIES

Which company Maven repository and npm registry take the jars and the packages?

Story: S77
Default taken: a local file repository only, nothing published. `npm run publish:jars` and `npm publish --workspace <package>` work once addresses and credentials are set.
Answer: open

### Q-DRAFT-CELL-RENDERING

Shall workflow modules draw cells of the lists themselves, as the interview answer `Q-CELL-RENDERING` wishes?

Story: S77
Default taken: no. The skill does not generate this yet, so modules bring columns whose values the cockpit draws. A wish for later; it needs a decision on the data entry and a story of its own.
Answer: open

### Q-DRAFT-LOAN-OFFICER-USER

Which test user shows the header button of the blueprint `cockpit-header-extension-application`?

Story: S77
Default taken: `officer` with password `officer` in the group `LOAN_OFFICERS`, in `keycloak/realm.json`, for local use only, like `clerk`.
Answer: open

### Q-DRAFT-BLUEPRINT-SNAPSHOTS

May the live test depend on the snapshots of VanillaBP 2.0.0-SNAPSHOT and the Business Cockpit 1.0.0-SNAPSHOT that the blueprints use?

Story: S77
Default taken: yes, through `e2e/live/maven-settings.xml` (Maven Central snapshot repository, no token); the test clones the blueprints once into `e2e/live/blueprints` (ignored by Git; `BC_BLUEPRINTS` names another checkout). Moves to releases when they exist.
Answer: open
