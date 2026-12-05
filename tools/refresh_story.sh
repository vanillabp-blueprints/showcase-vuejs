#!/bin/sh
# Rewrite the cost row of a story whose sub-agent finished after the row was written.
# Usage: tools/refresh_story.sh <story id> <agent id>
set -e
cd "$(dirname "$0")/.."
row=$(python3 tools/cost_row.py "$2" "$1")
python3 - "$1" "$row" <<'PY'
import sys
story, row = sys.argv[1:3]
lines = open('COSTS.md').read().split('\n')
lines = [row if line.startswith(f'| {story} |') else line for line in lines]
open('COSTS.md', 'w').write('\n'.join(lines))
PY
git commit -q COSTS.md -m "Refresh cost of $1

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PUQtmreHHa4dJZRR8DkqjP"
echo "$row"
