#!/bin/sh
set -e
# Proves by build and test: PKG-050, PKG-051, PKG-053, PKG-056, PKG-065, PKG-057
npm run build --workspace packages/bc-types
npm run build --workspace packages/bc-module-host
for module in react-module vue-module angular-module; do
  (cd e2e/modules/$module && npm install --no-audit --no-fund && npm run build)
done
test -f e2e/modules/test/modules.test.mjs
node --test packages/bc-module-host/test/host.test.mjs e2e/modules/test/modules.test.mjs
