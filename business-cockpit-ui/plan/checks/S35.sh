#!/bin/sh
set -e
# Proves by test: EXT-005, EXT-007, EXT-008, EXT-009, EXT-010, EXT-011
npm run build --workspace packages/bc-types
npm run build --workspace packages/bc-module-host
for module in react-module vue-module angular-module; do
  (cd e2e/modules/$module && npm install --no-audit --no-fund && npm run build)
done
node --test packages/bc-module-host/test/host.test.mjs
npx playwright test --grep "EXT-005|EXT-007|EXT-008|EXT-009|EXT-010|EXT-011"
