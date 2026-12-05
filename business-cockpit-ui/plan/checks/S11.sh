#!/bin/sh
set -e
npx playwright test --grep "NAV-031|NAV-032|NAV-034|I18N-001|I18N-002|I18N-004"
