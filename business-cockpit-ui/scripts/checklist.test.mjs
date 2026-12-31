import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The reference is a file of the skill business-cockpit-creator, which lives in a repository of its own. BC_REFERENCE names a
// copy of it, from the commit which behindTheReference.json names. The workflow of this repository fetches one. Without it
// the two tests which need the reference are skipped.
const referenceFile = process.env.BC_REFERENCE;
const withoutReference = !referenceFile && 'BC_REFERENCE names no copy of the reference';
const behind = JSON.parse(readFileSync(new URL('behindTheReference.json', import.meta.url), 'utf8'));
const itemPattern = /^\| `([A-Z]+-\d{3})` \|(.*)\|([^|]*)\|\s*$/gm;

const itemsOf = (file) =>
  [...readFileSync(file, 'utf8').matchAll(itemPattern)].map(([, id, text, applies]) => ({ id, text: text.trim(), applies: applies.trim() }));

const referenceItems = referenceFile ? itemsOf(referenceFile) : [];
const checklistItems = itemsOf('CHECKLIST.md');

test('PKG-063 the checklist keeps every item of the reference, apart from the ones it is known to be behind on', { skip: withoutReference }, () => {
  assert.ok(referenceItems.length > 400, 'found only ' + referenceItems.length + ' items in the reference');
  const kept = new Set(checklistItems.map((item) => item.id));
  const lost = referenceItems.filter((item) => !kept.has(item.id)).map((item) => item.id);
  assert.deepEqual(lost.sort(), behind.missing);
});

test('PKG-063 every item the checklist is behind on has a reason, and no reason is left over', () => {
  assert.deepEqual(Object.keys(behind.reasons).sort(), [...behind.missing, ...behind.changed].sort());
  for (const [id, reason] of Object.entries(behind.reasons)) assert.ok(reason.length > 20, id);
});

test('PKG-063 an item the answers rule out is marked not chosen with its question id', () => {
  const marked = checklistItems.filter((item) => item.applies.startsWith('not chosen'));
  assert.ok(marked.length > 0);
  for (const item of marked) {
    assert.match(item.applies, /`Q-[A-Z0-9-]+`/, item.id + ' names no question');
  }
});

test('PKG-063 the items of the customer have ids from CUST-001 on without a gap', () => {
  const customerIds = checklistItems.filter((item) => item.id.startsWith('CUST-')).map((item) => item.id);
  assert.ok(customerIds.length > 0);
  const expected = customerIds.map((_, index) => 'CUST-' + String(index + 1).padStart(3, '0'));
  assert.deepEqual(customerIds, expected);
});

test('PKG-063 an item keeps its text, apart from the ones the checklist is known to be behind on', { skip: withoutReference }, () => {
  const referenceText = new Map(referenceItems.map((item) => [item.id, item.text]));
  const changed = checklistItems.filter((item) => referenceText.has(item.id) && referenceText.get(item.id) !== item.text);
  assert.deepEqual(changed.map((item) => item.id).sort(), behind.changed);
});

test('PKG-063 every end-to-end test starts its title with the id of an item of the checklist', () => {
  const known = new Set(checklistItems.map((item) => item.id));
  const specFiles = readdirSync('e2e', { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.spec.ts') && !file.includes('node_modules'));
  for (const file of specFiles) {
    const titles = [...readFileSync(join('e2e', file), 'utf8').matchAll(/\btest\(\s*['"`]([^'"`]*)['"`]/g)].map((match) => match[1]);
    for (const title of titles) {
      const [id] = title.split(' ');
      assert.ok(known.has(id), file + ': "' + title + '" does not start with an id of the checklist');
    }
  }
});
