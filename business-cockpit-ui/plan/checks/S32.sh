#!/bin/sh
set -e
# Proves by build and test: PKG-006, PKG-009, PKG-017, PKG-020, PKG-033, PKG-039
npm run build --workspace packages/bc-types
npm run build --workspace packages/bc-module-kit --if-present
npm run build --workspace packages/bc-module-host
npm run build --workspace packages/bc-theme
npm run build --workspace packages/ui
node --test scripts/packages.test.mjs packages/bc-module-kit/test/*.test.mjs
