#!/bin/sh
set -e
# Proves that the tests do not depend on HOST_PORTOFFSET, that the simulator and the Keycloak realm offer the same users,
# and that docker-compose.yaml and the tests name the same Keycloak tag.
cd "$(dirname "$0")/../.."

echo "== the unit tests, with and without HOST_PORTOFFSET"
HOST_PORTOFFSET=30000 npm test
HOST_PORTOFFSET= npm test

echo "== the Playwright dev server does not take the offset"
grep -q "HOST_PORTOFFSET: '0'" playwright.config.ts

echo "== every spec takes test from the shared fixture, and the fixture proves itself"
if grep -ln "import {[^}]*\btest\b[^}]*} from '@playwright/test'" packages/ui/e2e/*.spec.ts; then exit 1; fi
test -f packages/ui/e2e/fixtures.ts
npx playwright test packages/ui/e2e/fixtures.spec.ts packages/ui/e2e/settings.spec.ts --project=chromium -g "FIX-|SET-007"

echo "== the closed questions are gone"
if grep -nE "Q-DRAFT-(SIMULATOR-USERS|TEST-USER-VISITOR|LOAN-OFFICER-USER|KEYCLOAK-VERSION)" plan/QUESTIONS.md; then exit 1; fi

echo "== the specs touched by the story"
HOST_PORTOFFSET=30000 npx playwright test --project chromium -g "EXT-010|TL-005|EXT-04[49]|EXT-05[2-5]|TF-026|TF-014" > /tmp/s79-playwright.log 2>&1 || { cat /tmp/s79-playwright.log; exit 1; }
tail -3 /tmp/s79-playwright.log
if grep -n "\[console\." /tmp/s79-playwright.log; then echo "the dev server printed a console message"; exit 1; fi

echo "== nothing is left running"
for port in 5173 8082 8084 8085 5175 5178 5179 5180; do
  if ss -ltn "sport = :$port" | grep -q LISTEN; then echo "port $port is still in use"; exit 1; fi
done
echo "S79 passes"
