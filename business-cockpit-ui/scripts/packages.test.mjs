import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const filesBelow = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });

test('PKG-006 the types library has no dependencies and no peer dependencies', () => {
  const pkg = json('packages/bc-types/package.json');
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.equal(pkg.peerDependencies, undefined);
  assert.notEqual(pkg.private, true);
});

test('PKG-017 the types library carries ui-uri-types.json and one constant for each value', () => {
  const values = json('packages/bc-types/ui-uri-types.json');
  assert.deepEqual(values.map((value) => value.name), ['ES_MODULES', 'EXTERNAL']);
  const pkg = json('packages/bc-types/package.json');
  assert.ok(pkg.files.includes('ui-uri-types.json'), 'ui-uri-types.json is in the files of the package');
  const constants = read('packages/bc-types/src/index.ts');
  for (const { name, description } of values) {
    assert.ok(description.length > 0);
    assert.match(constants, new RegExp(`UI_URI_TYPE_${name} = '${name}'`));
  }
});

test('PKG-033 the theme sets every custom property the types library names', () => {
  const names = [...read('packages/bc-types/src/theme-tokens.ts').matchAll(/'(--[a-z0-9-]+)'/g)].map((match) => match[1]);
  assert.ok(names.length > 10);
  const css = read('packages/bc-theme/src/tokens.css');
  for (const name of names) assert.match(css, new RegExp(`^\\s*${name}\\s*:`, 'm'), `${name} is set by the theme`);
});

test('PKG-033 the user interface and every dev shell take their look from the theme', () => {
  assert.match(read('packages/ui/src/vuetify.ts'), /@acme\/bc-theme/);
  for (const shell of readdirSync(join(root, 'packages')).filter((name) => name.startsWith('bc-dev-shell-'))) {
    assert.ok(json(`packages/${shell}/package.json`).dependencies['@acme/bc-theme'], shell);
  }
});

const dist = join(root, 'packages/ui/dist');

test('PKG-009 the bundle contains no part of any workflow module', { skip: !existsSync(dist) }, () => {
  const files = filesBelow(dist);
  assert.equal(files.some((file) => file.endsWith('bc-manifest.json')), false);
  const code = files.filter((file) => /\.(js|html)$/.test(file)).map((file) => readFileSync(file, 'utf8')).join('\n');
  assert.equal(code.includes('@vanillabp/bc-module-kit'), false);
  assert.equal(/customElements\.define\(\s*["'`]bc-/.test(code), false);
});

test('PKG-020 the bundle has no import map, no es-module-shims and no module federation', { skip: !existsSync(dist) }, () => {
  const html = read('packages/ui/dist/index.html');
  assert.equal(html.includes('importmap'), false);
  const text = filesBelow(dist).filter((file) => /\.(js|html)$/.test(file)).map((file) => readFileSync(file, 'utf8')).join('\n');
  assert.equal(text.includes('es-module-shims'), false);
  assert.equal(text.includes('__federation'), false);
  const manifests = ['package.json', ...readdirSync(join(root, 'packages')).map((name) => `packages/${name}/package.json`)];
  for (const manifest of manifests) {
    const pkg = json(manifest);
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    assert.deepEqual(names.filter((name) => /federation|es-module-shims|import-map/.test(name)), [], manifest);
  }
});

test('PKG-049 the module host depends on the module kit only and has no framework', () => {
  const pkg = json('packages/bc-module-host/package.json');
  assert.deepEqual(Object.keys(pkg.dependencies), ['@acme/bc-module-kit']);
  assert.equal(pkg.peerDependencies, undefined);
});

test('PKG-049 no code of the user interface imports a module by itself', () => {
  const sources = filesBelow(join(root, 'packages/ui/src')).filter((file) => /\.(ts|vue|js)$/.test(file));
  assert.ok(sources.length > 0);
  for (const file of sources) {
    assert.equal(/(^|[^.\w$])import\s*\(/m.test(readFileSync(file, 'utf8')), false, `${file} calls import()`);
  }
});
