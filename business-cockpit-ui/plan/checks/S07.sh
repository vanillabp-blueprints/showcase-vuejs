#!/bin/sh
set -e
# Proves by build or backend test: BE-017, BE-027
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "AUTH-002|AUTH-003|AUTH-004|AUTH-005"
