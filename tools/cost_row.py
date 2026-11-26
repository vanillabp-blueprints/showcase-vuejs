#!/usr/bin/env python3
"""Sum the token usage of one sub-agent transcript and print a COSTS.md row.

Usage: cost_row.py <agentId or path of a .jsonl> <story label> <duration text>
The transcript is a JSONL file; one API message can appear on several lines,
so usage is counted once per message id (the last line of that message wins).
Prices: Claude Sonnet 5.5, USD per million tokens (platform.claude.com pricing).
"""
import glob, json, sys
from datetime import datetime

TASKS = glob.glob('/tmp/claude-1000/-workspaces-showcase-vuejs/*/tasks')[0]
PRICE = dict(input=2.00, write5m=2.50, write1h=4.00, read=0.10, output=10.00)

agent, label = sys.argv[1:3]
duration = sys.argv[3] if len(sys.argv) > 3 else None
stamps = []
messages = {}
path = agent if agent.endswith('.jsonl') else f'{TASKS}/{agent}.output'
for line in open(path):
    entry = json.loads(line)
    message = entry.get('message') or {}
    if entry.get('timestamp'):
        stamps.append(datetime.fromisoformat(entry['timestamp'].replace('Z', '+00:00')))
    if entry.get('type') == 'assistant' and message.get('usage') and message.get('id'):
        messages[message['id']] = message['usage']

total = dict(input=0, write5m=0, write1h=0, read=0, output=0)
for usage in messages.values():
    created = usage.get('cache_creation') or {}
    write5m = created.get('ephemeral_5m_input_tokens', usage.get('cache_creation_input_tokens', 0))
    total['input'] += usage.get('input_tokens', 0)
    total['write5m'] += write5m
    total['write1h'] += created.get('ephemeral_1h_input_tokens', 0)
    total['read'] += usage.get('cache_read_input_tokens', 0)
    total['output'] += usage.get('output_tokens', 0)

if duration is None and len(stamps) > 1:
    seconds = int((max(stamps) - min(stamps)).total_seconds())
    duration = f'{seconds // 60} min {seconds % 60} s'
cost = sum(total[k] * PRICE[k] for k in total) / 1_000_000
write = total['write5m'] + total['write1h']
print(f"| {label} | {duration} | {len(messages)} | {total['input']:,} | {write:,} | {total['read']:,} | {total['output']:,} | {cost:.2f} |")
