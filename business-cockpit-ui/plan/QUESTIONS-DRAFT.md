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


## ASK-ACT016 Is the header part of ACT-016 proven?

Story: S23
Date: 2026-11-26
Default taken: ACT-016 is proven for the list only. The story that builds the header of an open task (slice `task-page`, TF- ids) must add the test that the header shows the same claim behaviour.
Why this default: no task page existed in S23.
Answer: open

## Q-DRAFT-LIVE-ROWS-ABOVE-LIMIT (S30)

How many rows may a capped list hold when a live update adds rows above the limit?

Default taken: the limit plus the rows added live (`rowsAllowedOf` in listLimit.ts), because the server has not counted them yet. The list does not add rows live yet; the story of live updates must call it.

## ASK-FLAKY-TL028 TL-028 fails once under load

Story: S30
Date: 2026-11-26
Default taken: leave the test as it is; the story that touches the status line next (or the final test story) makes the footer-position assertion wait for the layout to settle instead of reading it at once. Do not loosen what the test proves.
Why this default: one failure in a full run, green alone; the cause is a layout read under load.
Answer: open

## ASK-MEASURE-CASES The memory measurement does not cover the case list yet

Story: S30
Date: 2026-11-26
Default taken: the story of the slice `case-list` adds the case list to `e2e/measure.spec.ts` (SRCH-031).
Why this default: the case list was a placeholder in S30.
Answer: open

## Q-DRAFT-KIT-FROM-VANILLABP (S32)

May the module kit start as an adaptation of the VanillaBP kit source?

Default taken: yes, the files are taken from `@vanillabp/bc-module-kit` 0.1.0-snapshot.6 (Apache-2.0, LICENSE and NOTICE kept) and renamed to `@acme`; the skill asks for an own writing. Later stories extend them with the cockpit's own parts.

## Q-DRAFT-THEME-ROW-TOKENS (S32)

Which values have the row-state tokens `--bc-row-*` of the theme?

Default taken: plain green, amber, red, grey and the subtle text colour, with a dark variant; the user interface still uses the Vuetify colours for its rows. A later story that restyles rows switches to these tokens.

## ASK-FLAKY-SRCH011 SRCH-011 fails once under load

Story: S32
Date: 2026-11-26
Default taken: leave as is; the final test story (every checklist item has a passing test) stabilises it and TL-028 (ASK-FLAKY-TL028) by waiting for the condition instead of a fixed read. Do not loosen what the tests prove.
Why this default: green when run alone, red once in a full run under load.
Answer: open

## Q-DRAFT-ANGULAR-NEWEST (S34)

Which Angular release do the test modules use, Angular 20 of Q-MODULE-FRAMEWORKS or the newest?

Default taken: the newest (22.3.0), because PKG-056 asks for the newest release of each framework whatever the interview says. The dev shells and the interview answer stay at Angular 20 (zoneless).
