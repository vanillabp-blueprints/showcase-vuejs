#!/bin/sh
set -e
node e2e/conformance/build.mjs
npx playwright test --grep "EXT-040"
