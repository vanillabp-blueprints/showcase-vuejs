#!/bin/sh
set -e
# Proves by build or backend test: BE-016
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "TF-014|NOTI-001|NOTI-002|NOTI-003"
