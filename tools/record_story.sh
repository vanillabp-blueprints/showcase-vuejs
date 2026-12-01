#!/bin/sh
# Append the cost row of a finished story to COSTS-business-cockpit.md and commit it.
# Usage: tools/record_story.sh <story id> <agent id>
set -e
cd "$(dirname "$0")/.."
python3 tools/cost_row.py "$2" "$1" >> COSTS-business-cockpit.md
git add COSTS-business-cockpit.md
git commit -q COSTS-business-cockpit.md -m "Record cost of $1

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PUQtmreHHa4dJZRR8DkqjP"
