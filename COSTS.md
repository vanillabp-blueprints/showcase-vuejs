# Costs

Model: Claude Sonnet 5.5 (`claude-sonnet-5-5`). Prices from https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-26, USD per million tokens:

| Input | Cache write (5 min) | Cache read | Output |
|-------|---------------------|------------|--------|
| 2.00  | 2.50                | 0.10       | 10.00  |

Est. cost = (input × 2.00 + cache write × 2.50 + cache read × 0.10 + output × 10.00) / 1,000,000. Cache writes are priced as 5-minute writes. A cell with `n/a` means the harness did not report that number for the story.

| Story | Duration | # Messages | Input tokens | Cache write | Cache read | Output tokens | Est. cost USD |
|-------|----------|------------|--------------|-------------|------------|---------------|---------------|
| Interview and plan (main agent, S00) | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
