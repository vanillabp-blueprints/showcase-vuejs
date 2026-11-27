# Questions draft


## Q-DRAFT-BASE-PATH (S02)

Shall the base path of the GUI API be a build-time or a run-time value?

Default taken: build-time, the Vite variable `VITE_GUI_API_BASE_PATH`, default `/gui/api/v1`. A run-time value (for example from `index.html`) can replace it later in `guiApiBasePath.ts` alone.

## Q-DRAFT-DEV-SHELL-USER (S03)

Which call chooses the user below `/dev-shell/user/**` of the simulator?

Default taken: `PUT /dev-shell/user/{id}?groups=a,b` (POST works too). The dev shell simulator of VanillaBP is the original; the simulator adapts once a dev shell story needs the exact call.

## Q-DRAFT-KEYCLOAK-VERSION (S06)

Which Keycloak image runs locally and in the tests?

Default taken: `quay.io/keycloak/keycloak:26.0.7`, named in docker-compose.yaml and in the login test. Change both together.

## Q-DRAFT-MY-TASKS-BASE-PATH (S10)

Which call counts My tasks?

Default taken: the base path `/gui/api/v1/current-user` (client `clientOfMyTasks` in guiApiClients.ts). The other way is the base path `/gui/api/v1` with a filter on `assignee.id`; only counts.ts changes then.

## Q-DRAFT-TEST-USER-VISITOR (S16)

Which second user of the local realm proves that a user in no group sees nothing?

Default taken: `visitor` with password `visitor`, no group, in `keycloak/realm.json`. It is for local use only, like `clerk`.

## Q-DRAFT-PRIMARY-FILTER-PER-LIST (S17)

Is the primary filter last chosen kept once, or once per list?

Default taken: once per list, `bc:primaryFilter:all-tasks` and `bc:primaryFilter:my-tasks`. One shared key changes only `primaryFilterSettingKeyOf` in primaryFilters.ts.


## Q-DRAFT-KIT-FROM-VANILLABP (S32)

May the module kit start as an adaptation of the VanillaBP kit source?

Default taken: yes, the files are taken from `@vanillabp/bc-module-kit` 0.1.0-snapshot.6 (Apache-2.0, LICENSE and NOTICE kept) and renamed to `@acme`; the skill asks for an own writing. Later stories extend them with the cockpit's own parts.

## Q-DRAFT-THEME-ROW-TOKENS (S32, S75)

Which values have the row-state tokens `--bc-row-*` of the theme?

Default taken: the design system has no row tokens, so green, amber, red and grey stay own values, light and dark (dark for the system setting and for the explicit choice); the user interface still uses the Vuetify colours for its rows. A later story that restyles rows switches to these tokens.

## Q-DRAFT-ANGULAR-NEWEST (S34)

Which Angular release do the test modules use, Angular 20 of Q-MODULE-FRAMEWORKS or the newest?

Default taken: the newest (22.3.0), because PKG-056 asks for the newest release of each framework whatever the interview says. The dev shells and the interview answer stay at Angular 20 (zoneless).

## Q-DRAFT-THEME-SETTING (S75)

Which key keeps the choice of the theme?

Default taken: `bc:theme` with the value `system`, `light` or `dark`; no value means system. The choice sets `data-theme` on the root element (not set for system) and the Vuetify theme.

## ASK-FLAKY-LOAD Full playwright suite has one or two load-timing failures per run

Story: S59
Date: 2026-11-27
Default taken: tests that fail in the full run and pass alone (AUTH-006, SRCH-018, TF-017 back) are made stable by the final test story (S76): find the cause (parallel workers, heap measurement under load, tab closing, request count at startup), e.g. limit the workers for the memory and tab specs or make the assertions wait for a condition. Do not loosen what a test proves.
Why this default: three full runs after S59 were never green with the same tests.
Answer: open

## Q-DRAFT-DEV-SHELL-REPORT-IN-PROCESS (S67)

How does a test put user tasks and cases into the TypeScript simulator?

Default taken: in process, `simulator.reportUserTask(...)` and `reportWorkflow(...)`, called by the small script `packages/bc-dev-shell-vue/test-app/simulator.ts`. The BPMS API of the simulator (`/bpms/api/v1_1`) still takes only the registration of a module; a later story that needs a module's reports through HTTP adds them.

## Q-DRAFT-DEV-SHELL-VUE-NO-SFC (S67)

Is the Vue dev shell written in single file components?

Default taken: no, TypeScript with render functions, so `tsc` builds the published package without the Vue compiler. The package is used from its source in the tests (Vite alias); the test module's own components are `.vue` files.

## Q-DRAFT-DEV-SHELL-ACTIONS (S68)

What does the dev shell do for a request it cannot answer?

Default taken: claim, unclaim, assign and unassign show an info toast and resolve; any other unknown action (the page bus until it is built) is refused with `UNKNOWN_ACTION` naming the action, and a warning toast shows the same text. A different choice changes `shellActions.ts` alone.

## Q-DRAFT-SIMULATOR-USERS (S69)

Which users and groups does the TypeScript simulator offer the dev shell?

Default taken: `john` (ADMIN, RISK_ASSESSMENT), `jane` (RISK_ASSESSMENT), `joe` (ADMIN), as in the dev shell simulator of VanillaBP; the JWT secret is plain text in `e2e/simulator/src/simulator.ts`. `createSimulator(users)` takes other users.

## Q-DRAFT-ANGULAR-DEV-SERVER (S71d)

Which Vite plugin compiles Angular in the dev server of the Angular dev shell, so that the dev server swaps a component while typing?

Default taken: `@analogjs/vite-plugin-angular` 2.9.8 with `liveReload: true` (AOT compile, Angular's component HMR), on Vite 8 and Angular 20.3. The newest Analog (3.0.0) was less than two weeks old. The shell source is compiled in `full` mode by the test app (alias to `src/index.ts`), the published `dist` is built by `ngc` in `partial` mode. Another plugin or `ng serve` changes `test-app/vite.config.ts` only.

## Q-DRAFT-DEV-SHELL-OVERLAYS-REACT-ANGULAR (S71c)

DS-027 asks for toasts and dialogs from the design library (Vuetify 4.3). Vuetify is a Vue library: what do the dev shells of React and Angular use?

Default taken: they draw toasts as plain elements and the dialog as a native modal `<dialog>` (the page below it takes no clicks), styled with the theme tokens, as S71b and S71d did for the header. Only the Vue shell uses Vuetify components. A later story may restyle them to look like Vuetify's snackbar and dialog.
