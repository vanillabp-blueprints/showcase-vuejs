#!/bin/sh
set -e
# Proves by build or backend test: PKG-061, BE-018, BE-019
# TODO(first step of the story): write the checks for these ids here. Until then this check fails.
npx playwright test --grep "EXT-058"
