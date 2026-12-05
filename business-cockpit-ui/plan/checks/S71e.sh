#!/bin/sh
set -e
# The dev shells of React and Angular run the tests of DS-010 to DS-015, the dev shell of Vue still runs its own.
npm run build -w @acme/bc-module-host
npx tsc -p packages/bc-dev-shell-react --noEmit
npx ngc -p packages/bc-dev-shell-angular
npx ngc -p packages/bc-dev-shell-angular/test-app/tsconfig.json --noEmit
npx playwright test --project dev-shell-react --project dev-shell-angular --project dev-shell-vue --grep "DS-010|DS-011|DS-012|DS-013|DS-014|DS-015"
