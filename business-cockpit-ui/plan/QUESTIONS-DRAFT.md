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

## ASK-TL021 Is TL-021 proven end to end?

Story: S18
Date: 2026-11-26
Default taken: TL-021 is proven only on the UI side (the filter sends the right mode). The story that builds the follow-up action (slice `actions`) must add a test that a task put aside leaves the default list and comes back in `All open`, and a backend check if the cockpit allows one.
Why this default: the follow-up action did not exist yet in S18.
Answer: open
