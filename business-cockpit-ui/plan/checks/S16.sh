#!/bin/sh
set -e
# Proves by backend test: BE-020
(cd ../business-cockpit-backend && mvn -o -q test -pl application -Dtest=ListsOfTheGuiApiTest -Dsurefire.failIfNoSpecifiedTests=false)
npx playwright test --grep "COL-017|COL-018|COL-019|COL-021|TL-033"
