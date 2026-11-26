#!/bin/sh
set -e
# Proves by build and test: PKG-040, PKG-041, PKG-042, PKG-043, PKG-048, PKG-049
npm run build --workspace packages/bc-types
npm run build --workspace packages/bc-module-host
npm run build --workspace packages/ui
test -f packages/bc-module-kit/test/kit.test.mjs
node --test packages/bc-module-kit/test/kit.test.mjs scripts/packages.test.mjs
