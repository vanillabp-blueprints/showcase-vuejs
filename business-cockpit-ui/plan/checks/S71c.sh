#!/bin/sh
set -e
# The dev shells of React and Angular run the tests of DS-007, DS-008, DS-009, DS-016 and DS-027, the dev shell of Vue still runs its own,
# and DS-028 (generated clients) is proven for all three shells.
node --test scripts/dev-shells.test.mjs
npx tsc -p packages/bc-dev-shell-react --noEmit
npx ngc -p packages/bc-dev-shell-angular/test-app/tsconfig.json --noEmit
npx playwright test --project dev-shell-react --project dev-shell-angular --project dev-shell-vue --grep "DS-007|DS-008|DS-009|DS-016|DS-027"
