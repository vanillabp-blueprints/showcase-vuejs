#!/bin/sh
set -e
# Proves by build or backend test: PKG-061, BE-018, BE-019; EXT-058 against a running backend
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend

echo "== PKG-061 the README of the UI repository"
for words in "npm run build" "publish:jars" "npm run dev" "docker build" "docker run" "npx playwright test"; do
  grep -q -- "$words" README.md || { echo "README.md of the UI misses: $words"; exit 1; }
done

echo "== BE-018 the README of the backend: users, environment, order of the builds, ui.version"
for words in "clerk" "visitor" "BPMS_API_USERNAME" "cockpit release" "ui.version"; do
  grep -q -- "$words" "$backend/README.md" || { echo "README.md of the backend misses: $words"; exit 1; }
done
if grep -q "workerId" "$backend/README.md"; then echo "workerId is for Kafka, the interview says no"; exit 1; fi

echo "== BE-019 test users belong into keycloak/realm.json"
for words in "keycloak/realm.json" "groups" "--import-realm" "docker compose down"; do
  grep -q -- "$words" "$backend/README.md" || { echo "README.md of the backend misses: $words"; exit 1; }
done

echo "== EXT-058 the conformance test against a running backend, nginx image and serve.mjs"
BC_LIVE=1 npx playwright test --project live
