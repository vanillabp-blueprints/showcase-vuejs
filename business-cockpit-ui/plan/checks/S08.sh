#!/bin/sh
set -e
# Proves by build or backend test: BE-032
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "AUTH-006|AUTH-008|AUTH-009|AUTH-010|AUTH-007"
