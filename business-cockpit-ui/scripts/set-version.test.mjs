import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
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

test('a new version lands in the root and in every workspace', async () => {
  const folder = await copyOfRepository();
  await setVersion('2.3.4', { folder, install: false });
  for (const file of ['package.json', 'packages/bc-types/package.json', 'packages/ui/package.json', 'e2e/compare/package.json']) {
    assert.equal((await readJson(folder, file)).version, '2.3.4', file);
  }
});

test('a dependency between workspaces gets the new version, other dependencies keep theirs', async () => {
  const folder = await copyOfRepository();
  await setVersion('2.3.4', { folder, install: false });
  const kit = await readJson(folder, 'packages/bc-module-kit/package.json');
  assert.equal(kit.dependencies['@acme/bc-types'], '2.3.4');
  const ui = await readJson(folder, 'packages/ui/package.json');
  assert.equal(ui.dependencies['@acme/bc-module-kit'], '2.3.4');
  assert.equal(ui.dependencies.vue, '3.5.46');
});

test('a version which is no semantic version is refused', async () => {
  const folder = await copyOfRepository();
  await assert.rejects(setVersion('latest', { folder, install: false }), /semantic version/);
});
