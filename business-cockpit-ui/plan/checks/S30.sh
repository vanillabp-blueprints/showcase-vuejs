#!/bin/sh
set -e
node --test packages/ui/test/listLoading.test.mjs
npx playwright test --grep "SRCH-029|SRCH-030|SRCH-031|SRCH-032"
