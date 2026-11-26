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


## Q-DRAFT-LIVE-ROWS-ABOVE-LIMIT (S30)

How many rows may a capped list hold when a live update adds rows above the limit?

Default taken: the limit plus the rows added live (`rowsAllowedOf` in listLimit.ts), because the server has not counted them yet. The list does not add rows live yet; the story of live updates must call it.


## Q-DRAFT-KIT-FROM-VANILLABP (S32)

May the module kit start as an adaptation of the VanillaBP kit source?

Default taken: yes, the files are taken from `@vanillabp/bc-module-kit` 0.1.0-snapshot.6 (Apache-2.0, LICENSE and NOTICE kept) and renamed to `@acme`; the skill asks for an own writing. Later stories extend them with the cockpit's own parts.

## Q-DRAFT-THEME-ROW-TOKENS (S32)

Which values have the row-state tokens `--bc-row-*` of the theme?

Default taken: plain green, amber, red, grey and the subtle text colour, with a dark variant; the user interface still uses the Vuetify colours for its rows. A later story that restyles rows switches to these tokens.

## Q-DRAFT-ANGULAR-NEWEST (S34)

Which Angular release do the test modules use, Angular 20 of Q-MODULE-FRAMEWORKS or the newest?

Default taken: the newest (22.3.0), because PKG-056 asks for the newest release of each framework whatever the interview says. The dev shells and the interview answer stay at Angular 20 (zoneless).

## ASK-EXT043 EXT-043 second half: entries load when a task or case page is shown

Story: S38
Date: 2026-11-26
Default taken: EXT-043 is proven for list rows and, in S44 (TF-001), for the task page: it loads its entries when shown. The case-page story proves the same for the page of a case.
Why this default: no task page existed in S38.
Answer: open

## ASK-EXT056-PAGES Are the areas of a task page and a case page proven for EXT-056?

Story: S40
Date: 2026-11-26
Default taken: EXT-056 and `page.sendTo` between real areas are proven in the browser for the areas of a task page (S45, TF-016, TF-022). The case-page story must call `setUpPart` with `workflowArea`, join each area at `pageBus` and prove the same.
Why this default: no task page and no case page existed in S40.
Answer: open

## ASK-LIST-NODES-GROW A mounted list holds more DOM nodes after each visit

Story: S50
Date: 2026-11-27
Default taken: SRCH-018 leaves to the notifications screen (which shows no list), as before the case list existed, and measures there. A scratch run with the list mounted again after each visit showed the node count growing by about 2000 per visit, on the task list too and without any change of S50. The cause is not found.
Why this default: the case list made the old stand-in screen a real list, so the test measured a mounted list. The test keeps its point (what a list held is gone after leaving).
Answer: open
