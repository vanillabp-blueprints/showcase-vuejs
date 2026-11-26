#!/bin/sh
set -e
# Proves by build or backend test: BE-004
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "NAV-001|NAV-002|TL-008|TL-012|TL-013"
