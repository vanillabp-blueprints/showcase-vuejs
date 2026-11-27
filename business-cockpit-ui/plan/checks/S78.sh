#!/bin/sh
set -e
# Proves that the simulator follows the BPMS API and the dev shell simulator API exactly (contract test over both OpenAPI files),
# that nothing reports in process any more, and that every suite which uses the simulator still passes.
cd "$(dirname "$0")/../.."

echo "== the copies of the public OpenAPI files name their source"
for file in v1_1 dev-shell-simulator-api; do
  head -n 1 "e2e/simulator/specs/$file.yaml" | grep -q "^# Source: https://raw.githubusercontent.com/vanillabp/business-cockpit/" || { echo "e2e/simulator/specs/$file.yaml names no source"; exit 1; }
done

echo "== nothing reports in process and nobody uses the PUT variant of the user choice"
# The simulator's own test is left out: it asks for a PUT on purpose, to see it refused.
if grep -rnE "\.(reportUserTask|reportWorkflow)\(|request\.put\([^)]*dev-shell|dev-shell/user/[^\n]*method: 'PUT'" e2e packages scripts --include=*.ts --include=*.mjs --include=*.js --include=*.vue --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=blueprints | grep -v "^e2e/simulator/test/"; then
  echo "in-process reporting or the PUT variant is still used"; exit 1
fi

echo "== the contract test and the simulator tests"
node --test e2e/simulator/test/*.test.mjs

echo "== the suites which run against the simulator"
npx playwright test --project conformance --project compare --project dev-shell-vue --project dev-shell-react --project dev-shell-angular

echo "== nothing is left running"
for port in 8081 8082 8083 8084 8085 5175 5178 5179 5180; do
  if ss -ltn "sport = :$port" | grep -q LISTEN; then echo "port $port is still in use"; exit 1; fi
done
echo "S78 passes"
