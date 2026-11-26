#!/bin/sh
set -e
# Proves by build and unit tests: PKG-063, PKG-064, PKG-054
cd "$(dirname "$0")/../.."

echo "== PKG-063 the checklist keeps every item of the reference"
node --test scripts/checklist.test.mjs

echo "== PKG-064 the dev server and the script dev"
node --test packages/ui/test/devServer.test.mjs
grep -q '^## Developing against the backend' README.md

echo "== PKG-054 the simulator answers without a backend"
node --test e2e/simulator/test/*.test.mjs
test -z "$(find . \( -name node_modules -o -name build -o -name dist \) -prune -o -name pom.xml -print)"
echo "S03 passes"
