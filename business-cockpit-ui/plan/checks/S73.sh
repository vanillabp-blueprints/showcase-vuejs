#!/bin/sh
set -e
# Proves by build or backend test: PKG-011, PKG-024, PKG-025, PKG-032, PKG-036, PKG-037
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
types_library=$(cd packages/bc-types >/dev/null && pwd)

echo "== PKG-011 upload into a Maven repository, PKG-032 Renovate, PKG-025 the nginx image"
node --test scripts/publish-jars.test.mjs scripts/renovate.test.mjs scripts/nginx-image.test.mjs

echo "== PKG-037 the README of the backend names the order and why"
grep -q "cockpit release" "$backend/README.md"
grep -q "circle" "$backend/README.md"
grep -q "bc-types.local" "$backend/README.md"

echo "== PKG-036 the types jar, PKG-024 the route to the user interface behind the login"
test -f packages/bc-types/ui-uri-types.json
cd "$backend"
mvn -o -B verify -Dbc-types.local="$types_library"
