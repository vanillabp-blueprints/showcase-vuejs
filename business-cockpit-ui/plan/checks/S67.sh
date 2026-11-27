#!/bin/sh
set -e
cd "$(dirname "$0")/../.."
# PKG-034, DS-001, DS-028: the packages and the generated clients (unit tests), and the build of the dev shells
node --test scripts/dev-shells.test.mjs e2e/simulator/test/*.mjs
npm run build -w @acme/bc-dev-shell-vue -w @acme/bc-dev-shell-react -w @acme/bc-dev-shell-angular
test -f packages/bc-dev-shell-vue/src/generated/dev-shell-simulator-api/index.ts
# DS-002, DS-003, DS-004: the dev shell of Vue with a module of its own, against the simulator
npx playwright test --project dev-shell-vue --grep "DS-001|DS-002|DS-003|DS-028|DS-004"
