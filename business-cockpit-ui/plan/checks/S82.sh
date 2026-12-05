#!/bin/sh
set -e
# Proves: QUESTIONS.md holds no Q-DRAFT entry, no text of the output calls com.acme or @acme a placeholder,
# HANDOVER.md has the corrected hand-over, INTERVIEW.md has its Rules section. Static only; no stack is started.
cd "$(dirname "$0")/../.."
workspace=$(cd .. && pwd)

echo "== questions"
if grep -n "Q-DRAFT" plan/QUESTIONS.md; then echo "a Q-DRAFT entry is left"; exit 1; fi
grep -q "checked" plan/QUESTIONS.md || { echo "QUESTIONS.md does not name the rule of the checked sources"; exit 1; }
if grep -n "^Answer: open" plan/QUESTIONS.md; then echo "an unanswered entry is left"; exit 1; fi

echo "== no text calls the chosen values a placeholder"
files="$workspace/README.md README.md ../business-cockpit-backend/README.md HANDOVER.md INTERVIEW.md CHECKLIST.md plan/QUESTIONS.md $(ls plan/S[0-9]*.md | grep -v '/S82.md$')"
# a line that has com.acme or @acme and the word placeholder, or the old section and the old entry
if grep -hnEi "(com\.acme|@acme).*placeholder|placeholder.*(com\.acme|@acme)" $files | grep -vi "not placeholders"; then echo "a text calls a chosen value a placeholder"; exit 1; fi
if grep -nE "^Answer: Placeholder" INTERVIEW.md; then echo "an interview answer starts with Placeholder"; exit 1; fi
if grep -nE "Placeholders to replace|Q-DRAFT-PLACEHOLDERS|Replacing the placeholders" HANDOVER.md; then echo "the placeholder list is in HANDOVER.md"; exit 1; fi

echo "== hand-over"
for words in "a snapshot until the release 1.0.0 exists" "drop the snapshot repository" "What could come next" "Cell rendering by workflow modules" "snapshots of the blueprint applications define" "local only"; do
  grep -q -- "$words" HANDOVER.md || { echo "HANDOVER.md misses: $words"; exit 1; }
done
n=$(grep -ci "cell rendering" HANDOVER.md)
[ "$n" = 1 ] || { echo "cell rendering is named $n times in HANDOVER.md, not once"; exit 1; }

echo "== interview rules"
grep -q "^## Rules" INTERVIEW.md || { echo "INTERVIEW.md has no section Rules"; exit 1; }
sed -n '/^## Rules/,/^## Q-/p' INTERVIEW.md | grep -q "never asked again" || { echo "Rules misses: never asked again"; exit 1; }
sed -n '/^## Rules/,/^## Q-/p' INTERVIEW.md | grep -q "not placeholders" || { echo "Rules misses: not placeholders"; exit 1; }

echo "== the other checks and tests that read these texts"
node --test scripts/angularDevServer.test.mjs
echo "S82 passes"
