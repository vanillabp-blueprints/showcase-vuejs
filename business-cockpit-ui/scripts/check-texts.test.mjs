import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = new URL('./check-texts.mjs', import.meta.url).pathname;

const folderWith = (files) => {
  const folder = mkdtempSync(join(tmpdir(), 'texts-'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, `${name}.ts`), content);
  return folder;
};

const checkTexts = (folder) => spawnSync('node', [script, folder, 'en'], { encoding: 'utf8' });

test('I18N-006 complete language files pass', () => {
  const folder = folderWith({
    en: "export const en = { cases: 'Cases', logout: 'Log out' };",
    de: "export const de = { cases: 'Vorgänge', logout: 'Abmelden' };",
  });
  assert.equal(checkTexts(folder).status, 0);
});

test('I18N-006 a missing key fails and names the file and the key', () => {
  const folder = folderWith({
    en: "export const en = { cases: 'Cases', logout: 'Log out' };",
    de: "export const de = { cases: 'Vorgänge' };",
  });
  const result = checkTexts(folder);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /de\.ts/);
  assert.match(result.stderr, /logout/);
});

test('I18N-006 the language files of the user interface miss no key', async () => {
  const { missingKeys } = await import('./check-texts.mjs');
  const folder = new URL('../packages/ui/src/locales', import.meta.url).pathname;
  assert.deepEqual(await missingKeys(folder, 'en'), []);
});
