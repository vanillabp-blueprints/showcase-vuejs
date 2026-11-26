#!/bin/sh
set -e
# Proves by build or backend test: PKG-034
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "DS-001|DS-002|DS-003|DS-028|DS-004"
