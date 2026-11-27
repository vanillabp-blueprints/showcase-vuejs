#!/bin/sh
set -e
# The dev shell of React runs the tests of its ids, the dev shell of Vue still runs its own, and the neutral parts of the shells are tested.
node --test packages/bc-module-host/test/*.test.mjs
npx tsc -p packages/bc-dev-shell-react --noEmit
npx playwright test --project dev-shell-react --project dev-shell-vue --grep "DS-00[1-6]"
