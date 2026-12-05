#!/bin/sh
set -e
# Proves by build: PKG-044, PKG-035, PKG-045, PKG-019, PKG-002, PKG-062
cd "$(dirname "$0")/../.."

echo "== PKG-019 the Maven repository logic (unit tests)"
node --test scripts/*.test.mjs

echo "== PKG-044 one npm repository, one lock file (the three test modules of e2e/modules are no workspaces and keep their own)"
node --input-type=module -e '
import { readFileSync, readdirSync } from "node:fs";
const root = JSON.parse(readFileSync("package.json", "utf8"));
const expected = ["packages/bc-types", "packages/bc-module-kit", "packages/bc-module-host", "packages/bc-theme", "packages/ui", "packages/bc-dev-shell-*", "e2e/compare"];
if (JSON.stringify(root.workspaces) !== JSON.stringify(expected)) throw new Error("workspaces are " + JSON.stringify(root.workspaces));
const shells = readdirSync("packages").filter((name) => name.startsWith("bc-dev-shell-"));
if (shells.length !== 3) throw new Error("expected three dev shells, found " + shells);
'
test -f package-lock.json
locks=$(find . -name package-lock.json -not -path '*/node_modules/*' -not -path './e2e/modules/*' | wc -l)
test "$locks" -eq 1 || { echo "expected one package-lock.json, found $locks"; exit 1; }

echo "== PKG-062 generator pinned exactly, Node 24, generated folders ignored"
node --input-type=module -e '
import { readFileSync } from "node:fs";
const root = JSON.parse(readFileSync("package.json", "utf8"));
const pin = root.devDependencies["@hey-api/openapi-ts"];
if (!/^\d+\.\d+\.\d+$/.test(pin)) throw new Error("generator is not pinned exactly: " + pin);
if (!/^>=\s*24/.test(root.engines.node)) throw new Error("engines.node is " + root.engines.node);
'
for generated in packages/ui/src/generated packages/bc-types/src/generated build; do
  git check-ignore -q "$generated/x" || { echo "$generated is not ignored by Git"; exit 1; }
done

echo "== PKG-035, PKG-002, PKG-045 the build, on a PATH without Java, Maven or Gradle"
cleanPath=""
oldIfs=$IFS; IFS=:
for folder in $PATH; do
  if [ ! -x "$folder/java" ] && [ ! -x "$folder/mvn" ] && [ ! -x "$folder/gradle" ]; then
    cleanPath="$cleanPath:$folder"
  fi
done
IFS=$oldIfs
rm -rf build packages/ui/src/generated packages/bc-types/src/generated
log=$(mktemp)
env PATH="${cleanPath#:}" npm run build > "$log" 2>&1 || { cat "$log"; exit 1; }
if env PATH="${cleanPath#:}" sh -c 'command -v java || command -v mvn || command -v gradle' >/dev/null 2>&1; then
  echo "the clean PATH still has Java"; exit 1
fi

node --input-type=module -e '
import { readFileSync } from "node:fs";
const log = readFileSync(process.argv[1], "utf8");
// The three dev shells are one step of the order, so their order among themselves is free.
// The module kit is plain JavaScript and has no build step.
const steps = [["bc-types"], ["bc-module-host"], ["bc-theme"], ["ui"], ["bc-dev-shell-vue", "bc-dev-shell-react", "bc-dev-shell-angular"], ["compare"]];
const positionOf = (name) => {
  const at = log.search(new RegExp("^> .*" + name + "@\\S+ build$", "m"));
  if (at < 0) throw new Error("workspace was not built: " + name);
  return at;
};
let last = -1;
for (const step of steps) {
  const positions = step.map(positionOf);
  if (Math.min(...positions) < last) throw new Error("workspaces built out of order: " + step);
  last = Math.max(...positions);
}
const jarAt = log.search(/build-jars/);
if (jarAt < last) throw new Error("the UI jar is not built after the workspaces");
' "$log"

echo "== PKG-002 the generated client exists and is not committed"
test -f packages/ui/src/generated/official-gui-api/index.ts
test -f packages/ui/src/generated/cockpit-gui-api/index.ts
test -z "$(git ls-files packages/ui/src/generated packages/bc-types/src/generated build)"

echo "== PKG-045 the UI jar is built last"
ls build/jars/*.jar >/dev/null
unzip -l build/jars/*.jar | grep -q 'static/index.html'
rm -f "$log"
echo "S01 passes"
