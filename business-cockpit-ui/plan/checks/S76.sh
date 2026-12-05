#!/bin/sh
set -e
# Proves that every id of plan/ids.txt is named by a test, a build step or a check script, and runs everything.
cd "$(dirname "$0")/../.."

echo "== every id is named by a test or a check"
places="e2e packages/*/e2e packages/*/test scripts plan/checks ../business-cockpit-backend/application/src ../business-cockpit-backend/types"
existing=""
for place in $places; do
  [ -e "$place" ] && existing="$existing $place"
done
for id in $(cat plan/ids.txt); do
  grep -rqs --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=target "$id" $existing || { echo "no test names $id"; exit 1; }
done

echo "== the checks that prove ids by files and by the build (PKG-, BE- and AUTH-008)"
sh plan/checks/S01.sh
sh plan/checks/S02.sh
sh plan/checks/S04.sh
sh plan/checks/S05.sh

echo "== the user interface: type check, texts, unit tests, module tests"
(cd packages/ui && npx vue-tsc --noEmit)
npm run check:texts
npm test
npm run test:modules

echo "== the end-to-end suite"
npx playwright test

echo "== the backend"
types_library=$(cd packages/bc-types >/dev/null && pwd)
(cd ../business-cockpit-backend && mvn -o -q -B verify -Dbc-types.local="$types_library")
echo "S76 passes"
