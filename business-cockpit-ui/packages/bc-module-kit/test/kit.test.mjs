import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from '../src/index.js';
import * as types from '@acme/bc-types';

const kitFolder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(kitFolder, 'bin/bc-check-entries.js');
const pkg = JSON.parse(readFileSync(join(kitFolder, 'package.json'), 'utf8'));

function moduleBuild(files, entries) {
  const folder = mkdtempSync(join(tmpdir(), 'bc-module-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
  const manifest = join(folder, 'bc-manifest.json');
  writeFileSync(manifest, JSON.stringify({ manifestVersion: 1, entries }));
  return manifest;
}

function check(manifest, ...options) {
  return spawnSync(process.execPath, [script, manifest, ...options], { encoding: 'utf8' });
}

const columns = (name) => `export function ${name}() { return []; }`;

test('PKG-040 a module with the four data entries and a visual entry passes', () => {
  const manifest = moduleBuild(
    {
      'list.js': columns('userTaskListColumns'),
      'cases.js': columns('workflowListColumns'),
      'form.js': columns('userTaskForm'),
      'page.js': columns('workflowPage'),
      'element.js': 'customElements.define("bc-x", class extends HTMLElement {});',
    },
    { UserTaskList: 'list.js', WorkflowList: 'cases.js', UserTaskForm: 'form.js', WorkflowPage: 'page.js', Form: 'element.js' },
  );
  assert.equal(check(manifest).status, 0);
});

test('PKG-040 a test entry which imports a framework fails', () => {
  for (const framework of ['react', 'vue', '@angular/core']) {
    const manifest = moduleBuild({ 'list.js': `import { x } from "${framework}";` }, { UserTaskList: 'list.js' });
    const result = check(manifest);
    assert.notEqual(result.status, 0, framework);
    assert.match(result.stderr, new RegExp(framework));
  }
});

test('PKG-041 EXPORT_NAMES maps the four minimum entries and Header, and DATA_ENTRIES is its keys', () => {
  assert.deepEqual(kit.EXPORT_NAMES, {
    UserTaskList: 'userTaskListColumns',
    WorkflowList: 'workflowListColumns',
    UserTaskForm: 'userTaskForm',
    WorkflowPage: 'workflowPage',
    Header: 'header',
  });
  assert.deepEqual(kit.DATA_ENTRIES, Object.keys(kit.EXPORT_NAMES));
  assert.equal(kit.AREA_ALL, 'all');
  assert.deepEqual(
    [kit.USER_TASK_LIST, kit.WORKFLOW_LIST, kit.USER_TASK_FORM, kit.WORKFLOW_PAGE],
    ['UserTaskList', 'WorkflowList', 'UserTaskForm', 'WorkflowPage'],
  );
});

test('PKG-041 the size limit is 32 KB by default and applies to the four entries and to --data-entry', () => {
  const big = (size) => `export const text = "${'x'.repeat(size)}";`;
  const under = moduleBuild({ 'list.js': big(32 * 1024 - 100) }, { UserTaskList: 'list.js' });
  assert.equal(check(under).status, 0);
  const over = moduleBuild({ 'list.js': big(32 * 1024) }, { UserTaskList: 'list.js' });
  assert.notEqual(check(over).status, 0);
  const header = moduleBuild({ 'header.js': big(32 * 1024) }, { Header: 'header.js' });
  assert.notEqual(check(header).status, 0, 'Header is a data entry of the interview, so no --data-entry is needed');
  const pages = moduleBuild({ 'pages.js': big(32 * 1024) }, { Pages: 'pages.js' });
  assert.equal(check(pages).status, 0, 'an entry the interview did not choose is visual without --data-entry');
  assert.notEqual(check(pages, '--data-entry', 'Pages').status, 0);
});

test('PKG-042 a data entry imports files of its own folder only', () => {
  const fine = moduleBuild({ 'list.js': 'import "./lib/a.js";', 'lib/a.js': 'import "../b.js";', 'b.js': '' }, { UserTaskList: 'list.js' });
  assert.equal(check(fine).status, 0);
  const cases = {
    'a bare name': [{ 'list.js': 'import "lodash";' }, /lodash/],
    'a file that does not exist': [{ 'list.js': 'import "./gone.js";' }, /gone\.js/],
    'a file imported by an imported file': [{ 'list.js': 'import "./a.js";', 'a.js': 'import "left-pad";' }, /left-pad/],
    'a dynamic import of a bare name': [{ 'list.js': 'import("lodash");' }, /lodash/],
  };
  for (const [name, [files, message]] of Object.entries(cases)) {
    const result = check(moduleBuild(files, { UserTaskList: 'list.js' }));
    assert.notEqual(result.status, 0, name);
    assert.match(result.stderr, message, name);
  }
});

test('PKG-042 a data entry does not import a file outside the folder of the manifest', () => {
  const folder = mkdtempSync(join(tmpdir(), 'bc-module-'));
  mkdirSync(join(folder, 'build'));
  writeFileSync(join(folder, 'outside.js'), '');
  writeFileSync(join(folder, 'build/list.js'), 'import "../outside.js";');
  const manifest = join(folder, 'build/bc-manifest.json');
  writeFileSync(manifest, JSON.stringify({ manifestVersion: 1, entries: { UserTaskList: 'list.js' } }));
  const result = check(manifest);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside the folder/);
});

test('PKG-042 a file of the manifest is no whole address, does not start with / and has no ..', () => {
  for (const file of ['https://example.org/list.js', '//example.org/list.js', '/list.js', '../list.js', 'a/../../list.js']) {
    const result = check(moduleBuild({ 'list.js': '' }, { UserTaskList: file }));
    assert.notEqual(result.status, 0, file);
  }
});

test('PKG-043 the module kit offers the names of @vanillabp/bc-module-kit', () => {
  const names = [
    'USER_TASK_LIST', 'WORKFLOW_LIST', 'USER_TASK_FORM', 'WORKFLOW_PAGE', 'DATA_ENTRIES', 'EXPORT_NAMES', 'AREA_ALL',
    'MANIFEST_FILE_NAME', 'MANIFEST_VERSION', 'BcManifestError', 'checkManifest', 'readManifest',
  ];
  for (const name of names) assert.notEqual(kit[name], undefined, name);
  assert.equal(typeof kit.defineBcElement, 'function');
});

test('PKG-043 the module kit does not depend on @vanillabp and ships no host', () => {
  const all = JSON.stringify({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies, ...pkg.bundledDependencies });
  assert.equal(all.includes('@vanillabp'), false);
  assert.equal(pkg.bundleDependencies, undefined);
  for (const file of ['src/index.js', 'src/check.js', 'src/manifest.js', 'src/protocol.js', 'src/define-element.js', 'src/element-names.js']) {
    const source = readFileSync(join(kitFolder, file), 'utf8');
    assert.equal(source.includes('@vanillabp'), false, file);
    assert.equal(/\bfetch\s*\(|[^{]\bimport\s*\(\s*[^'\s]/.test(source), false, `${file} fetches and loads nothing`);
  }
});

test('PKG-048 the module kit depends on the types library only, without peers, and exports all of it again', () => {
  assert.deepEqual(Object.keys(pkg.dependencies), ['@acme/bc-types']);
  assert.equal(pkg.peerDependencies, undefined);
  for (const name of Object.keys(types)) assert.equal(kit[name], types[name], name);
  assert.match(readFileSync(join(kitFolder, 'src/index.d.ts'), 'utf8'), /export \* from '@acme\/bc-types'/);
});
