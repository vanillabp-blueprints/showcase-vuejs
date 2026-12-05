#!/bin/sh
set -e
npx playwright test --grep "I18N-005"
node --test --test-name-pattern "I18N-006" scripts/check-texts.test.mjs
