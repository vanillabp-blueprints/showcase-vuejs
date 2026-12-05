import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = resolve(dirname(fileURLToPath(import.meta.url)), '../bin/bc-check-entries.js');

function moduleBuild(files, entries) {
  const folder = mkdtempSync(join(tmpdir(), 'bc-module-'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, name), content);
  const manifest = join(folder, 'bc-manifest.json');
  writeFileSync(manifest, JSON.stringify({ manifestVersion: 1, entries }));
  return manifest;
}

function check(manifest, ...options) {
  return spawnSync(process.execPath, [script, manifest, ...options], { encoding: 'utf8' });
}

test('PKG-039 a manifest whose entries all have a file passes', () => {
  const manifest = moduleBuild({ 'columns.js': 'export function columnsOfUserTask() { return []; }' }, { UserTaskList: 'columns.js' });
  assert.equal(check(manifest).status, 0);
});

test('PKG-039 an entry of the manifest without a file fails the build', () => {
  const manifest = moduleBuild({}, { UserTaskList: 'columns.js' });
  const result = check(manifest);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /columns\.js/);
});

test('PKG-039 a data entry larger than the limit fails the build', () => {
  const manifest = moduleBuild({ 'columns.js': `export const text = "${'x'.repeat(3000)}";` }, { UserTaskList: 'columns.js' });
  assert.equal(check(manifest, '--limit', '1kb').status === 0, false);
  assert.equal(check(manifest, '--limit', '4kb').status, 0);
});

test('PKG-039 a data entry with the files it imports counts them together', () => {
  const manifest = moduleBuild(
    { 'columns.js': 'import "./more.js";', 'more.js': `export const text = "${'x'.repeat(3000)}";` },
    { UserTaskList: 'columns.js' },
  );
  assert.notEqual(check(manifest, '--limit', '2kb').status, 0);
});

test('PKG-039 a data entry with framework code fails the build', () => {
  const manifest = moduleBuild({ 'columns.js': 'export const a = "__vue_app__";' }, { UserTaskList: 'columns.js' });
  const result = check(manifest);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /vue/);
});

test('PKG-039 a visual entry is checked for its file only', () => {
  const manifest = moduleBuild({ 'form.js': `export const a = "__vue_app__${'x'.repeat(40000)}";` }, { Form: 'form.js' });
  assert.equal(check(manifest).status, 0);
});

test('PKG-039 the script has no dependencies', async () => {
  const { default: pkg } = await import('../package.json', { with: { type: 'json' } });
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), ['@acme/bc-types']);
  assert.equal(pkg.bin['bc-check-entries'], 'bin/bc-check-entries.js');
  execFileSync(process.execPath, [script, '--help']);
});
