#!/bin/sh
set -e
# Proves by build and unit tests: PKG-055, PKG-047, PKG-046, PKG-014, PKG-008, PKG-052
cd "$(dirname "$0")/../.."
skill=/workspaces/showcase-vuejs/.claude/skills/business-cockpit-creator/references

echo "== PKG-046 set-version and the unit tests of the scripts and the user interface"
node --test scripts/*.test.mjs packages/ui/test/*.test.mjs
node --input-type=module -e '
import { readFileSync } from "node:fs";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const root = read("package.json");
const folders = ["packages/bc-types", "packages/bc-module-kit", "packages/bc-module-host", "packages/bc-theme", "packages/ui", "packages/bc-dev-shell-vue", "packages/bc-dev-shell-react", "packages/bc-dev-shell-angular", "e2e/compare"];
const privateOnes = ["packages/ui", "e2e/compare"];
if (root.private !== true) throw new Error("the root is not private");
for (const folder of folders) {
  const manifest = read(folder + "/package.json");
  if (manifest.version !== root.version) throw new Error(folder + " has version " + manifest.version);
  const isPrivate = manifest.private === true;
  if (isPrivate !== privateOnes.includes(folder)) throw new Error(folder + " has the wrong private flag");
  if (!isPrivate && manifest.publishConfig?.access !== "public") throw new Error(folder + " is published without access public");
}
'

echo "== PKG-047 exact versions between workspaces, linked from the workspace"
node --input-type=module -e '
import { readFileSync } from "node:fs";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const root = read("package.json");
const expected = {
  "packages/bc-types": [],
  "packages/bc-module-kit": ["bc-types"],
  "packages/bc-module-host": ["bc-module-kit"],
  "packages/bc-theme": [],
  "packages/ui": ["bc-module-host", "bc-module-kit", "bc-theme"],
  "packages/bc-dev-shell-vue": ["bc-module-host", "bc-module-kit", "bc-theme"],
  "packages/bc-dev-shell-react": ["bc-module-host", "bc-module-kit", "bc-theme"],
  "packages/bc-dev-shell-angular": ["bc-module-host", "bc-module-kit", "bc-theme"],
};
for (const [folder, names] of Object.entries(expected)) {
  const manifest = read(folder + "/package.json");
  const own = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies }).filter((name) => name.startsWith("@acme/")).sort();
  const wanted = names.map((name) => "@acme/" + name).sort();
  if (JSON.stringify(own) !== JSON.stringify(wanted)) throw new Error(folder + " depends on " + own + ", expected " + wanted);
  for (const name of own) {
    if (manifest.dependencies[name] !== root.version) throw new Error(folder + " names " + name + " as " + manifest.dependencies[name]);
  }
}
const lock = read("package-lock.json");
for (const name of ["bc-types", "bc-module-kit", "bc-module-host", "bc-theme"]) {
  if (lock.packages["node_modules/@acme/" + name]?.link !== true) throw new Error("the lock file does not link " + name);
}
'
npm ci --offline --dry-run --ignore-scripts >/dev/null

echo "== PKG-014 no Java build file in the UI repository, no package.json in the backend"
javaFiles=$(find . \( -name node_modules -o -name build -o -name dist \) -prune -o \( -name pom.xml -o -name 'build.gradle*' -o -name 'settings.gradle*' \) -print)
test -z "$javaFiles" || { echo "Java build files in the UI repository: $javaFiles"; exit 1; }
if [ -d ../business-cockpit-backend ]; then
  npmFiles=$(find ../business-cockpit-backend \( -name node_modules -o -name target \) -prune -o -name package.json -print)
  test -z "$npmFiles" || { echo "package.json in the backend: $npmFiles"; exit 1; }
fi

echo "== PKG-008 interview and checklist name the version of the reference"
version=$(sed -n 's/^Reference: //p' plan/INDEX.md)
test -n "$version"
test -f "$skill/reference-$version.md"
grep -q "^Reference: $version$" INTERVIEW.md
grep -q "^Reference version: $version$" CHECKLIST.md

echo "== PKG-052 a section for every question of the interview"
node --input-type=module -e '
import { readFileSync } from "node:fs";
const [skillFile, interviewFile] = process.argv.slice(1);
const asked = new Set([...readFileSync(skillFile, "utf8").matchAll(/^\| `(Q-[A-Z0-9-]+)`/gm)].map((match) => match[1]));
// A question the reference split into smaller ones is answered by the smaller ones.
asked.delete("Q-PAGE-AREAS");
if (asked.size < 50) throw new Error("found only " + asked.size + " questions in the reference");
const interview = readFileSync(interviewFile, "utf8");
const sections = interview.split(/^## /m).slice(1);
for (const id of asked) {
  const section = sections.find((text) => text.startsWith(id + "\n"));
  if (!section) throw new Error("no section for " + id);
  if (!/^(Answer|Not asked)/m.test(section)) throw new Error(id + " has neither an answer nor Not asked");
}
' "$skill/interview.md" INTERVIEW.md

echo "== PKG-055 the base path of the GUI API is named in one file"
test -f packages/ui/src/guiApiBasePath.ts
others=$(grep -rln 'gui/api/v1' packages/ui/src packages/ui/index.html packages/ui/vite.config.ts --exclude-dir=generated | grep -v 'guiApiBasePath.ts' || true)
test -z "$others" || { echo "other files name the GUI API path: $others"; exit 1; }
grep -q 'setConfig' packages/ui/src/guiApiClients.ts
grep -q 'official-gui-api' packages/ui/src/guiApiClients.ts
grep -q 'cockpit-gui-api' packages/ui/src/guiApiClients.ts
echo "S02 passes"
