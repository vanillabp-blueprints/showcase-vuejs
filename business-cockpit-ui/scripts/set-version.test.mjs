import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import semver from 'semver';
import { workspaceFoldersOf } from './npm-packages.mjs';
import { setVersion } from './set-version.mjs';

const readJson = async (folder, file) => JSON.parse(await readFile(join(folder, file), 'utf8'));

const copyOfRepository = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'set-version-'));
  const repository = join(import.meta.dirname, '..');
  await cp(join(repository, 'package.json'), join(folder, 'package.json'));
  for (const workspace of ['bc-types', 'bc-module-kit', 'bc-module-host', 'bc-theme', 'ui', 'bc-dev-shell-vue', 'bc-dev-shell-react', 'bc-dev-shell-angular'].map((name) => `packages/${name}`).concat('e2e/compare')) {
    await cp(join(repository, workspace, 'package.json'), join(folder, workspace, 'package.json'), { recursive: true });
  }
  return folder;
};

test('PKG-046 a new version lands in the root and in every workspace', async () => {
  const folder = await copyOfRepository();
  setVersion('2.3.4', { folder, install: false });
  for (const file of ['package.json', 'packages/bc-types/package.json', 'packages/ui/package.json', 'e2e/compare/package.json']) {
    assert.equal((await readJson(folder, file)).version, '2.3.4', file);
  }
});

test('PKG-047 a dependency between workspaces names a release exactly, other dependencies keep theirs', async () => {
  const folder = await copyOfRepository();
  setVersion('2.3.4', { folder, install: false });
  const kit = await readJson(folder, 'packages/bc-module-kit/package.json');
  assert.equal(kit.dependencies['@acme/bc-types'], '2.3.4');
  const ui = await readJson(folder, 'packages/ui/package.json');
  assert.equal(ui.dependencies['@acme/bc-module-kit'], '2.3.4');
  assert.equal(ui.dependencies.vue, '3.5.46');
});

test('PKG-047 a snapshot is named by a range which takes its published snapshots and its release, and no other version', async () => {
  const folder = await copyOfRepository();
  setVersion('2.3.4-SNAPSHOT', { folder, install: false });
  const range = (await readJson(folder, 'packages/bc-module-host/package.json')).dependencies['@acme/bc-module-kit'];
  assert.equal(range, '>=2.3.4-SNAPSHOT <2.3.5');
  for (const version of ['2.3.4-SNAPSHOT', '2.3.4-SNAPSHOT.0', '2.3.4-SNAPSHOT.12', '2.3.4']) assert.ok(semver.satisfies(version, range), version);
  for (const version of ['2.3.3', '2.3.5-SNAPSHOT.0', '2.3.5']) assert.equal(semver.satisfies(version, range), false, version);
});

test('PKG-046 the workspaces of this repository have its version, and name each other as set-version.mjs writes it', async () => {
  const repository = join(import.meta.dirname, '..');
  const { version } = await readJson(repository, 'package.json');
  const folder = await copyOfRepository();
  setVersion(version, { folder, install: false });
  for (const workspace of workspaceFoldersOf(repository)) {
    const file = join(workspace, 'package.json');
    assert.deepEqual(await readJson(repository, file), await readJson(folder, file), file);
  }
});

test('PKG-046 a version which is no semantic version is refused', async () => {
  const folder = await copyOfRepository();
  assert.throws(() => setVersion('latest', { folder, install: false }), /semantic version/);
});
