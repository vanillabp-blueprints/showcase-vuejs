#!/bin/sh
set -e
# Proves that the Angular dev shell and the Angular compare app are served by ng serve, that the Angular 22 test module has its own workspace,
# and that the remaining dev shell decisions hold.
cd "$(dirname "$0")/../.."

echo "== unit tests (ng serve, no Analog, Angular 22 module workspace, no .vue in the packages, native dialog with tokens, no open question)"
node --test scripts/angularDevServer.test.mjs scripts/dev-shells.test.mjs scripts/packages.test.mjs
node --test e2e/modules/test/*.test.mjs

echo "== the dev shell of Angular against ng serve (DS-002 hot reload and the rest)"
npx playwright test --project dev-shell-angular > /tmp/s80-playwright.log 2>&1 || { cat /tmp/s80-playwright.log; exit 1; }
tail -3 /tmp/s80-playwright.log
if grep -nE "\[console\.|\[WebServer\].*(rror|outside of Vite)" /tmp/s80-playwright.log; then echo "the dev server printed an error"; exit 1; fi

echo "== the compare project (the Angular app is served by ng serve too)"
npx playwright test --project compare > /tmp/s80-compare.log 2>&1 || { cat /tmp/s80-compare.log; exit 1; }
tail -3 /tmp/s80-compare.log
if grep -nE "\[console\.|\[WebServer\].*rror" /tmp/s80-compare.log; then echo "the dev server printed an error"; exit 1; fi

echo "== nothing is left running"
for port in 5173 5174 5176 5177 8082 8084 8085 5175 5178 5179 5180; do
  if ss -ltn "sport = :$port" | grep -q LISTEN; then echo "port $port is still in use"; exit 1; fi
done
echo "S80 passes"
