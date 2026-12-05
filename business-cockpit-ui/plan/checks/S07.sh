#!/bin/sh
set -e
# Proves by file checks, one backend test and Playwright: BE-017, BE-027, AUTH-002, AUTH-003, AUTH-004, AUTH-005
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
config=$backend/application/src/main/resources/config
test_file=$backend/application/src/test/java/com/acme/cockpit/login/ALoginAtKeycloakTest.java

echo "== BE-027 the directory of the application.yaml"
grep -q 'type: keycloak' "$config/application.yaml"
grep -q 'client-secret: ${KEYCLOAK_DIRECTORY_SECRET}' "$config/application.yaml"
grep -q 'user-id: username' "$config/application.yaml"
grep -q 'user-name-attribute: preferred_username' "$config/application.yaml"
grep -q 'aUserCanBeSearchedInTheDirectoryOfTheRealm' "$test_file"

echo "== BE-017 backend test: title, 401 for a list, redirect to the provider"
grep -q 'theTitleComesFromTheInformationAboutTheApplication' "$test_file"
grep -q 'aListWithoutLoginAnswers401' "$test_file"
grep -q 'aPageWithoutLoginIsSentOnToTheProvider' "$test_file"
(cd "$backend" && mvn -o -q -B verify)

echo "== AUTH-005 no login form, no user management, no rights check in the sources"
! grep -rniE 'type="password"|<form|v-if="[^"]*(isAdmin|hasRole|hasGroup)' packages/ui/src --include=*.vue --include=*.ts --exclude-dir=generated

echo "== AUTH-002 AUTH-003 AUTH-004 AUTH-005 Playwright"
npx playwright test --grep "AUTH-002|AUTH-003|AUTH-004|AUTH-005"
echo "S07 passes"
