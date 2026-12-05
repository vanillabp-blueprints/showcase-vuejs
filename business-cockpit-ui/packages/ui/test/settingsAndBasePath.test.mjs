import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const sourceFolder = new URL('../src/', import.meta.url);
const sources = readdirSync(sourceFolder).filter((name) => /\.(ts|vue)$/.test(name)).map((name) => [name, readFileSync(new URL(name, sourceFolder), 'utf8')]);

test('SET-007 the GUI API base path is a build setting only: import.meta.env is read in one file and nothing is fetched or read from window', () => {
  const readers = sources.filter(([, text]) => text.includes('import.meta.env')).map(([name]) => name);
  assert.deepEqual(readers, ['guiApiClients.ts']);
  for (const [name, text] of sources) {
    assert.doesNotMatch(text, /window\.(__|BC_|bc)\w*|fetch\(\s*['"`][^'"`]*config/i, name);
  }
  assert.match(readFileSync(new URL('guiApiBasePath.ts', sourceFolder), 'utf8'), /VITE_GUI_API_BASE_PATH/);
});

test('SET-008 my tasks has its own base path below the GUI API base path and no filter on the assignee', () => {
  assert.match(readFileSync(new URL('guiApiClients.ts', sourceFolder), 'utf8'), /\$\{guiApiBasePath\}\/current-user`/);
  for (const name of ['taskListFetch.ts', 'counts.ts', 'taskSearch.ts', 'taskActions.ts']) {
    assert.doesNotMatch(readFileSync(new URL(name, sourceFolder), 'utf8'), /assignee\.id|assignee['"]?\s*:|assigneeId/, name);
  }
});

test('THEME-001 the row colours stay: green, amber, red and grey, light and dark', () => {
  const css = readFileSync(new URL('../../bc-theme/src/tokens.css', import.meta.url), 'utf8');
  const values = (block) => Object.fromEntries([...block.matchAll(/--(bc-row-\w+):\s*(#[0-9A-Fa-f]{6})/g)].map(([, name, value]) => [name, value.toUpperCase()]));
  const light = values(css.slice(css.indexOf('/* The colours of a row'), css.indexOf('@media (prefers-color-scheme: dark)', css.indexOf('/* The colours of a row'))));
  const dark = values(css.slice(css.indexOf(':root[data-theme="dark"] {\n  --bc-row-new')));
  assert.deepEqual(light, { 'bc-row-new': '#2E7D32', 'bc-row-changed': '#B26A00', 'bc-row-removed': '#B3261E', 'bc-row-ended': '#D9D9D9' });
  assert.deepEqual(dark, { 'bc-row-new': '#66BB6A', 'bc-row-changed': '#FFB74D', 'bc-row-removed': '#EF9A9A', 'bc-row-ended': '#4A4A4A' });
});
