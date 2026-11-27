#!/bin/sh
set -e
npx playwright test --grep "LIVE-025|LIVE-005|LIVE-010"
