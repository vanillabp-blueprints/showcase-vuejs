#!/bin/sh
set -e
# Proves the setting keys, the build-time base path, my tasks below current-user, the pinned row tokens,
# and that the module kit and the types library share no long line with the VanillaBP kit.
cd "$(dirname "$0")/../.."

echo "== unit tests (base path at build time only, row tokens, kit own words, kit and host)"
node --test packages/ui/test/settingsAndBasePath.test.mjs packages/bc-module-kit/test/*.test.mjs packages/bc-module-host/test/*.test.mjs scripts/packages.test.mjs

echo "== the kit against the published package and the repository (downloaded files are only read)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
mkdir "$temp/npm" "$temp/repo"
(cd "$temp/npm" && npm pack @vanillabp/bc-module-kit --ignore-scripts --silent >/dev/null && mkdir unpacked && tar xzf ./*.tgz -C unpacked)
git clone --quiet --depth 1 https://github.com/vanillabp/business-cockpit-module-kit.git "$temp/repo"
VANILLABP_KIT_REFERENCE="$temp/npm/unpacked/package:$temp/repo/packages" node --test packages/bc-module-kit/test/own-words.test.mjs

echo "== keys, base path and my tasks in the browser"
npx playwright test --project chromium -g "TL-005|NAV-00|CUST-00|SET-00" > /tmp/s81-playwright.log 2>&1 || { cat /tmp/s81-playwright.log; exit 1; }
tail -3 /tmp/s81-playwright.log
if grep -nE "\[console\.|\[WebServer\].*rror" /tmp/s81-playwright.log; then echo "an error was printed"; exit 1; fi

echo "== the conformance test (EXT-040, EXT-058)"
npx playwright test --project conformance > /tmp/s81-conformance.log 2>&1 || { cat /tmp/s81-conformance.log; exit 1; }
tail -3 /tmp/s81-conformance.log
if grep -nE "\[console\.|\[WebServer\].*rror" /tmp/s81-conformance.log; then echo "an error was printed"; exit 1; fi
echo "S81 passes"
