#!/bin/sh
set -e
# Proves by file checks, backend tests and Playwright: BE-032, AUTH-006, AUTH-007, AUTH-008, AUTH-009, AUTH-010
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
test_file=$backend/application/src/test/java/com/acme/cockpit/login/ALoginAtKeycloakTest.java

echo "== BE-032 AUTH-007 AUTH-009 backend tests"
grep -q 'theIdTokenIsKeptInACookieOfItsOwn' "$test_file"
grep -q 'theLogoutEndsTheSessionAtTheProvider' "$test_file"
grep -q 'aReloadAfterTheLogoutAsksForANewLogin' "$test_file"
grep -q 'aDeepLinkSurvivesTheLogin' "$test_file"
grep -q 'post.logout.redirect.uris' $backend/keycloak/realm.json
(cd "$backend" && mvn -o -q -B verify)

echo "== AUTH-006 no timer in the sources"
! grep -rnE 'setInterval|setTimeout|EventSource|keepAlive' packages/ui/src --include=*.vue --include=*.ts --exclude-dir=generated

echo "== AUTH-008 the groups come from current-user, never from the token"
! grep -rniE 'jwt|atob\(|document\.cookie|localStorage|sessionStorage' packages/ui/src --include=*.vue --include=*.ts --exclude-dir=generated

echo "== AUTH-006 AUTH-007 AUTH-009 AUTH-010 Playwright"
npx playwright test --grep "AUTH-006|AUTH-007|AUTH-009|AUTH-010|AUTH-004"
echo "S08 passes"
