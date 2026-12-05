#!/bin/sh
# Proves: the cockpit library version is 1.0.0-SNAPSHOT in cockpit.json and in the backend pom, the tests name it,
# the texts say that the user moved it, the backend resolves the library in that version, and the OpenAPI files
# of the new version equal the ones the generated clients came from. Needs the local Maven repository and the network
# for the fetch. Stops at the first error.
cd "$(dirname "$0")/../.."
set -e

pom=../business-cockpit-backend/pom.xml

echo "== the version in both places"
grep -q '"version": "1.0.0-SNAPSHOT"' cockpit.json || { echo "cockpit.json does not name 1.0.0-SNAPSHOT"; exit 1; }
grep -q '<business-cockpit.version>1.0.0-SNAPSHOT</business-cockpit.version>' "$pom" || { echo "the backend pom does not name 1.0.0-SNAPSHOT"; exit 1; }
if grep -rn "0\.9\.0-SNAPSHOT" cockpit.json "$pom" scripts plan/checks README.md ../README.md ../business-cockpit-backend/README.md HANDOVER.md; then echo "the old version is still named"; exit 1; fi

echo "== the texts"
grep -q "1.0.0-SNAPSHOT" INTERVIEW.md && grep -q "2026-11-27" INTERVIEW.md || { echo "INTERVIEW.md does not say that the user moved the version"; exit 1; }
grep -q "1.0.0-SNAPSHOT" HANDOVER.md || { echo "HANDOVER.md does not name 1.0.0-SNAPSHOT"; exit 1; }

echo "== unit tests of the fetch script (same version in cockpit.json and the pom)"
node --test scripts/fetch-openapi.test.mjs

echo "== the OpenAPI files of the new version equal the committed simulator specs"
node scripts/fetch-openapi.mjs
tail -n +2 e2e/simulator/specs/dev-shell-simulator-api.yaml | diff - build/openapi/dev-shell-simulator-api.yaml

echo "== the backend resolves the library in the new version"
classpath=$(mktemp)
mvn -o -B -q -f "$pom" -pl application dependency:build-classpath -Dmdep.outputFile="$classpath"
tr ':' '\n' < "$classpath" | grep -q "business-cockpit/1.0.0-SNAPSHOT/" || { echo "the library 1.0.0-SNAPSHOT is not on the classpath"; rm -f "$classpath"; exit 1; }
rm -f "$classpath"
echo "S84 passes"
