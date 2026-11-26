# Costs
Model: Claude Sonnet 5.5 (`claude-sonnet-5-5`). Prices from https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-26, USD per million tokens:
| Input | Cache write (5 min) | Cache read | Output |
|-------|---------------------|------------|--------|
| 2.00  | 2.50                | 0.10       | 10.00  |
Est. cost = (input × 2.00 + cache write × 2.50 + cache read × 0.10 + output × 10.00) / 1,000,000. Cache writes are priced as 5-minute writes. Numbers come from the transcript of each sub-agent, summed by `tools/cost_row.py` (one count per API message). `# Messages` is the number of API messages of the sub-agent. Cache write is 5-minute writes at 2.50 and 1-hour writes at 4.00. `n/a` means no transcript exists for it. Duration is the wall-clock time the harness reported for the sub-agent.

| Story | Duration | # Messages | Input tokens | Cache write | Cache read | Output tokens | Est. cost USD |
|-------|----------|------------|--------------|-------------|------------|---------------|---------------|
| Main agent: interview, plan, steering (S00 to S18) | n/a (whole session so far) | 87 | 178 | 224,950 | 14,865,343 | 48,711 | 2.87 |
| S01 | 3 min 50 s | 21 | 42 | 98,070 | 1,642,256 | 18,400 | 0.59 |
| S02 | 3 min 9 s | 19 | 38 | 59,360 | 1,310,514 | 14,047 | 0.42 |
| S03 | 1 min 57 s | 17 | 34 | 50,094 | 1,045,220 | 12,843 | 0.36 |
| S04 | 1 min 31 s | 12 | 24 | 62,731 | 806,344 | 8,734 | 0.32 |
| S05 | 4 min 29 s | 24 | 48 | 76,649 | 1,894,291 | 19,815 | 0.58 |
| S06 | 10 min 41 s | 51 | 102 | 142,218 | 6,046,451 | 36,704 | 1.33 |
| S07 | 4 min 10 s | 19 | 38 | 59,725 | 1,263,873 | 12,104 | 0.40 |
| S08 | 13 min 27 s | 31 | 62 | 74,683 | 2,490,303 | 19,100 | 0.63 |
| S09 | 3 min 56 s | 17 | 34 | 50,173 | 1,052,701 | 9,557 | 0.33 |
| S10 | 6 min 23 s | 33 | 66 | 87,600 | 2,655,584 | 25,900 | 0.74 |
| S11 | 1 min 14 s | 8 | 16 | 37,539 | 397,362 | 6,893 | 0.20 |
| S12 | 1 min 20 s | 11 | 22 | 34,795 | 547,157 | 6,455 | 0.21 |
| S13 | 1 min 54 s | 13 | 26 | 42,927 | 722,919 | 7,333 | 0.25 |
| S14 | 3 min 41 s | 27 | 54 | 93,766 | 2,346,106 | 20,988 | 0.68 |
| S15 | 1 min 49 s | 13 | 26 | 42,585 | 734,604 | 8,515 | 0.27 |
| S16 | 9 min 10 s | 49 | 98 | 117,159 | 5,172,571 | 30,130 | 1.11 |
| S17 | 4 min 10 s | 21 | 42 | 81,052 | 1,614,256 | 21,970 | 0.58 |
| S18 | 1 min 23 s | 10 | 20 | 39,150 | 524,682 | 4,916 | 0.20 |
| S19 | 1 min 26 s | 12 | 24 | 40,100 | 650,615 | 5,351 | 0.22 |
| S20 | 4 min 25 s | 19 | 38 | 76,885 | 1,409,054 | 21,531 | 0.55 |
| S21 | 5 min 22 s | 21 | 42 | 63,614 | 1,487,039 | 15,802 | 0.47 |
| S22 | 2 min 47 s | 19 | 38 | 62,782 | 1,304,282 | 16,381 | 0.45 |
| S23 | 1 min 53 s | 14 | 28 | 57,138 | 876,504 | 7,815 | 0.31 |
| S24 | 9 min 45 s | 31 | 62 | 83,655 | 2,647,654 | 21,983 | 0.69 |
| S25 | 2 min 31 s | 15 | 30 | 55,039 | 912,022 | 10,077 | 0.33 |
| S26 | 1 min 20 s | 10 | 20 | 41,847 | 547,249 | 4,014 | 0.20 |
| S27 | 8 min 49 s | 29 | 58 | 93,744 | 2,604,359 | 25,295 | 0.75 |
| S28 | 8 min 52 s | 26 | 54 | 62,129 | 1,848,760 | 12,041 | 0.46 |
| S29 | 8 min 10 s | 27 | 56 | 79,660 | 2,262,929 | 16,407 | 0.59 |
| S30 | 8 min 0 s | 25 | 50 | 64,480 | 1,760,921 | 19,801 | 0.54 |
| S31 | 9 min 20 s | 23 | 46 | 66,832 | 1,708,795 | 13,356 | 0.47 |
| S32 | 5 min 22 s | 21 | 42 | 55,867 | 1,377,877 | 13,975 | 0.42 |
| S33 | 1 min 56 s | 13 | 26 | 44,817 | 746,525 | 9,246 | 0.28 |
