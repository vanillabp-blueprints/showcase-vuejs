#!/bin/sh
set -e
# Proves by backend test: BE-004
(cd ../business-cockpit-backend && mvn -o -q test -pl application -Dtest=ListControllersTest -Dsurefire.failIfNoSpecifiedTests=false)
npx playwright test --grep "NAV-001|NAV-002|TL-008|TL-012|TL-013"
