#!/bin/sh
set -e
# Proves by file checks and backend tests: BE-033, BE-034
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
security=$backend/application/src/main/java/com/acme/cockpit/security
tests=$backend/application/src/test/java/com/acme/cockpit

echo "== BE-033 the first rule lets ASYNC and ERROR through"
grep -q 'dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR)' $security/GuiSecurityConfiguration.java
first_rule=$(grep -n -E 'dispatcherTypeMatchers|requestMatchers|anyRequest' $security/GuiSecurityConfiguration.java | head -1)
echo "$first_rule" | grep -q dispatcherTypeMatchers
grep -q 'aClosedUpdateStreamWritesNoAuthenticationErrorIntoTheLog' $tests/login/ALoginAtKeycloakTest.java

echo "== BE-034 the client which went away is logged at DEBUG"
grep -q 'AsyncRequestNotUsableException' $security/ClientWentAway.java
grep -q 'aClientWhichWentAwayIsLoggedAtDebugOnly' $tests/security/ClientWentAwayTest.java
(cd "$backend" && mvn -o -q -B verify)
echo "S09 passes"
