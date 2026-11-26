#!/bin/sh
set -e
# Proves by build or backend test: BE-020
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "COL-017|COL-018|COL-019|COL-021|TL-033"
