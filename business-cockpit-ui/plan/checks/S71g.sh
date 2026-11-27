#!/bin/sh
set -e
# The dev shells of React and Angular run the tests of DS-023, DS-024, DS-025 and DS-026, the dev shell of Vue still runs its own.
npm run build -w @acme/bc-module-host
npx tsc -p packages/bc-dev-shell-react --noEmit
npx ngc -p packages/bc-dev-shell-angular
npx ngc -p packages/bc-dev-shell-angular/test-app/tsconfig.json --noEmit
npx playwright test --project dev-shell-react --project dev-shell-angular --project dev-shell-vue --grep "DS-023|DS-024|DS-025|DS-026"
