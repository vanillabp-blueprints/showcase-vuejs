#!/bin/sh
set -e
# The compare tests of DS-018 and DS-019 run for the dev shells of Vue, React and Angular against the built modules.
npm run build -w @acme/bc-module-host
npm run build --prefix e2e/modules/react-module
npm run build --prefix e2e/modules/angular-module
npx tsc -p packages/bc-dev-shell-react --noEmit
npx ngc -p packages/bc-dev-shell-angular
npx ngc -p packages/bc-dev-shell-angular/test-app/tsconfig.json --noEmit
npx ngc -p e2e/compare/app-angular/tsconfig.json --noEmit
npx playwright test --project compare
