#!/bin/sh
set -e
npx playwright test --grep "EXT-040"
