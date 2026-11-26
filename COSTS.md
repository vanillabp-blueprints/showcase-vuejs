# Costs

Model: Claude Sonnet 5.5 (`claude-sonnet-5-5`). Prices from https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-26, USD per million tokens:

| Input | Cache write (5 min) | Cache read | Output |
|-------|---------------------|------------|--------|
| 2.00  | 2.50                | 0.10       | 10.00  |

Est. cost = (input × 2.00 + cache write × 2.50 + cache read × 0.10 + output × 10.00) / 1,000,000. Cache writes are priced as 5-minute writes. A cell with `n/a` means the harness did not report that number for the story. The harness reports one total token count per sub-agent and the number of tool calls, no split. So `# Messages` holds the tool calls of the sub-agent, the split columns are `n/a`, and the total sits in the story column text. Cost stays `n/a` where the split is unknown.

| Story | Duration | # Messages | Input tokens | Cache write | Cache read | Output tokens | Est. cost USD |
|-------|----------|------------|--------------|-------------|------------|---------------|---------------|
| Interview and plan (main agent, S00) | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| S01 (total tokens 98,478) | 3 min 50 s | 20 tool calls | n/a | n/a | n/a | n/a | n/a |
| S02 (total tokens 86,695) | 3 min 9 s | 19 tool calls | n/a | n/a | n/a | n/a | n/a |
| S03 (total tokens 77,571) | 1 min 57 s | 16 tool calls | n/a | n/a | n/a | n/a | n/a |
| S04 (total tokens 90,114) | 1 min 31 s | 13 tool calls | n/a | n/a | n/a | n/a | n/a |
| S05 (total tokens 104,058) | 4 min 29 s | 24 tool calls | n/a | n/a | n/a | n/a | n/a |
| S06 (total tokens 169,706) | 10 min 41 s | 51 tool calls | n/a | n/a | n/a | n/a | n/a |
| S07 (total tokens 87,068) | 4 min 10 s | 18 tool calls | n/a | n/a | n/a | n/a | n/a |
| S08 (total tokens 101,777) | 13 min 27 s | 31 tool calls | n/a | n/a | n/a | n/a | n/a |
| S09 (total tokens 77,612) | 3 min 56 s | 16 tool calls | n/a | n/a | n/a | n/a | n/a |
| S10 (total tokens 115,122) | 6 min 23 s | 33 tool calls | n/a | n/a | n/a | n/a | n/a |
| S11 (total tokens 65,518) | 1 min 14 s | 8 tool calls | n/a | n/a | n/a | n/a | n/a |
| S12 (total tokens 62,157) | 1 min 20 s | 10 tool calls | n/a | n/a | n/a | n/a | n/a |
| S13 (total tokens 70,219) | 1 min 54 s | 12 tool calls | n/a | n/a | n/a | n/a | n/a |
| S14 (total tokens 121,128) | 3 min 41 s | 27 tool calls | n/a | n/a | n/a | n/a | n/a |
| S15 (total tokens 69,949) | 1 min 49 s | 13 tool calls | n/a | n/a | n/a | n/a | n/a |
| S16 (total tokens 144,569) | 9 min 10 s | 50 tool calls | n/a | n/a | n/a | n/a | n/a |
| S17 (total tokens 108,396) | 4 min 10 s | 20 tool calls | n/a | n/a | n/a | n/a | n/a |
| S18 (total tokens 66,537) | 1 min 23 s | 10 tool calls | n/a | n/a | n/a | n/a | n/a |
