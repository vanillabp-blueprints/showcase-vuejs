#!/bin/sh
set -e
# Proves the run against a running cockpit: the simulator takes the reports as the real BPMS API does, the conformance modules
# and the three blueprint applications pass against the running backend (EXT-040, EXT-058), the hand-over files are written,
# the questions are moved, and nothing is left running.
cd "$(dirname "$0")/../.."
workspace=$(cd .. && pwd)

echo "== the simulator and the real BPMS API take the same reports"
node --test e2e/simulator/test/*.test.mjs

echo "== the hand-over: the guide in the README of the backend, linked from the workspace and the UI"
grep -q "^## Try it by hand" "$workspace/business-cockpit-backend/README.md" || { echo "the README of the backend has no section 'Try it by hand'"; exit 1; }
for words in "docker compose up" "spring-boot:run" "docker run" "clerk" "officer" "visitor" "cockpit-user-task-application" "cockpit-workflow-details-application" "cockpit-header-extension-application" "docker compose down -v"; do
  grep -q -- "$words" "$workspace/business-cockpit-backend/README.md" || { echo "the guide misses: $words"; exit 1; }
done
grep -q "business-cockpit-backend/README.md#try-it-by-hand" "$workspace/README.md" || { echo "the README of the workspace does not link the guide"; exit 1; }
grep -q "business-cockpit-backend/README.md#try-it-by-hand" README.md || { echo "the README of the UI does not link the guide"; exit 1; }

echo "== the overview for the user and the next steps"
for words in "com.acme" "@acme" "a snapshot until the release 1.0.0 exists" "Angular 22" "What could come next" "plain toasts" "Next steps" "CI pipeline" "coverage" "publishing" "Renovate"; do
  grep -q -- "$words" HANDOVER.md || { echo "HANDOVER.md misses: $words"; exit 1; }
done

echo "== the questions are closed, the draft is gone"
test ! -e plan/QUESTIONS-DRAFT.md || { echo "plan/QUESTIONS-DRAFT.md is still there"; exit 1; }
if grep -q "Q-DRAFT" plan/QUESTIONS.md; then echo "plan/QUESTIONS.md still has a draft entry"; exit 1; fi

echo "== the conformance modules and the blueprint applications against the running backend (starts and stops docker compose, the backend, the nginx image, serve.mjs, the applications)"
BC_LIVE=1 npx playwright test --project live

echo "== nothing is left running"
left=$(docker ps -q)
[ -z "$left" ] || { echo "containers still run: $left"; exit 1; }
for port in 8080 8081 8090 4173 8180 27017; do
  if ss -ltn "sport = :$port" | grep -q LISTEN; then echo "port $port is still in use"; exit 1; fi
done
echo "S77 passes"
