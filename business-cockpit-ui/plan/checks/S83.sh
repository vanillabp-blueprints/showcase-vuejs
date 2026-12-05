#!/bin/sh
# Proves: the local Verdaccio starts from docker-compose.yaml, the root script publishes every public workspace
# package into it, @acme/bc-types and a package that is only proxied from npmjs.org install from it in an empty
# folder, a second publish of the same version fails clearly, and nothing is left running.
# Needs the built packages (npm run build) and Docker. Stops at the first error.
cd "$(dirname "$0")/../.."
root=$(pwd)
temp=$(mktemp -d)
cleanup() {
  docker compose -f "$root/docker-compose.yaml" down -v >/dev/null 2>&1
  rm -rf "$temp"
}
trap cleanup EXIT
set -e

echo "== unit tests (compose file, config, npmrc example, publish order)"
node --test scripts/publish-npm.test.mjs

echo "== text check and the hand-over words"
for file in README.md HANDOVER.md ../README.md; do
  grep -q "Verdaccio" "$file" || { echo "$file does not name Verdaccio"; exit 1; }
done
grep -q "publish:npm" README.md || { echo "README.md misses publish:npm"; exit 1; }
grep -q "publish:npm" ../README.md || { echo "the workspace README misses publish:npm"; exit 1; }
grep -q "34873" README.md || { echo "README.md misses the host port 4873 + offset"; exit 1; }
if grep -n "not published to the registry\|was never published\|package is not published" README.md HANDOVER.md ../README.md; then echo "stale text"; exit 1; fi

echo "== start the registry"
docker compose config -q
docker compose up -d --quiet-pull
timeout 120 bash -c 'until curl -sf http://localhost:4873/-/ping >/dev/null; do sleep 3; done' || { docker compose logs; echo "registry did not answer within 120 seconds"; exit 1; }

echo "== publish every workspace package"
# a user .npmrc with other tokens must not matter: use an own user config
: > "$temp/user.npmrc"
export NPM_CONFIG_USERCONFIG="$temp/user.npmrc"
node scripts/publish-npm.mjs
for name in bc-types bc-module-kit bc-module-host bc-theme bc-dev-shell-vue bc-dev-shell-react bc-dev-shell-angular; do
  curl -sf "http://localhost:4873/@acme%2f$name" | grep -q "\"@acme/$name\"" || { echo "@acme/$name is not in the registry"; exit 1; }
done

echo "== publishing the same version again fails clearly"
if node scripts/publish-npm.mjs >"$temp/again.log" 2>&1; then cat "$temp/again.log"; echo "a second publish succeeded"; exit 1; fi
grep -qiE "already|previously published|E403|E409" "$temp/again.log" || { cat "$temp/again.log"; echo "the failure is not clear"; exit 1; }
grep -q "bump the version" "$temp/again.log" || { cat "$temp/again.log"; echo "the failure names no way out"; exit 1; }

echo "== install in an empty folder, an own package and a proxied one"
mkdir "$temp/consumer"
cp .npmrc.example "$temp/consumer/.npmrc"
(cd "$temp/consumer" && printf '{"name":"consumer","version":"1.0.0","private":true}\n' > package.json \
  && npm install --no-audit --no-fund --registry http://localhost:4873/ @acme/bc-types@0.1.0-SNAPSHOT is-odd@3.0.1)
test -f "$temp/consumer/node_modules/@acme/bc-types/package.json" || { echo "bc-types did not install"; exit 1; }
test -f "$temp/consumer/node_modules/is-odd/package.json" || { echo "is-odd did not install"; exit 1; }
grep -q 'localhost:4873' "$temp/consumer/package-lock.json" || { echo "the lock file does not name the local registry"; exit 1; }

echo "== unpublish one package, then empty the registry"
node scripts/publish-npm.mjs --unpublish
if curl -sf "http://localhost:4873/@acme%2fbc-types" | grep -q '0.1.0-SNAPSHOT'; then echo "bc-types is still in the registry"; exit 1; fi
trap - EXIT
docker compose down -v
rm -rf "$temp"
if [ -n "$(docker ps -q)" ]; then docker ps; echo "a container is left"; exit 1; fi
echo "S83 passes"
