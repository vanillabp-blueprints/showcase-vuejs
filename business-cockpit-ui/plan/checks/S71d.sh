#!/bin/sh
set -e
# The dev shell of Angular runs the tests of its ids, and the dev shells of React and Vue still run their own.
npx ngc -p packages/bc-dev-shell-angular/test-app/tsconfig.json --noEmit
npx playwright test --project dev-shell-angular --project dev-shell-react --project dev-shell-vue --grep "DS-00[1-6]"
