#!/bin/sh
set -e
# BE-016: a notification mail reaches Mailpit (backend test with Testcontainers)
(cd ../business-cockpit-backend && mvn -o -q verify -Dtest=ANotificationMailTest -Dsurefire.failIfNoSpecifiedTests=false)
npx playwright test --grep "TF-014|NOTI-001|NOTI-002|NOTI-003"
