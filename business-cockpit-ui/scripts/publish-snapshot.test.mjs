// PKG-066, PKG-067, PKG-076, PKG-077, PKG-078: what is published, with which version and into which registry.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import yaml from 'js-yaml';
import { publicPackagesOf, repositoryRoot, workspaceFoldersOf } from './npm-packages.mjs';
import { publishRelease } from './publish-release.mjs';
import { nextSnapshotOf, publishSnapshot } from './publish-snapshot.mjs';
import { setVersion } from './set-version.mjs';

const read = (file) => readFileSync(join(repositoryRoot, file), 'utf8');
const packagesInTheOrderOfTheBuild = ['bc-types', 'bc-module-kit', 'bc-module-host', 'bc-theme', 'bc-dev-shell-angular', 'bc-dev-shell-react', 'bc-dev-shell-vue'];

let folder;

// A copy with the package.json files and empty places for what the build makes, so nothing in the repository changes.
beforeEach(() => {
  mock.method(console, 'log', () => {});
  folder = mkdtempSync(join(tmpdir(), 'publish-'));
  for (const path of ['', ...workspaceFoldersOf(repositoryRoot)]) {
    mkdirSync(join(folder, path), { recursive: true });
    cpSync(join(repositoryRoot, path, 'package.json'), join(folder, path, 'package.json'));
  }
  writeFileSync(join(folder, 'package-lock.json'), '{}');
  for (const { path, files } of publicPackagesOf(folder)) files.forEach((file) => mkdirSync(join(folder, path, file), { recursive: true }));
  setVersion('1.4.0-SNAPSHOT', { folder, install: false });
});
afterEach(() => mock.restoreAll());

/** Plays npm with a registry which holds the `published` versions of the packages, and writes down every call. */
const npmWith = (published, { refuses, registry = 'http://localhost:4873/' } = {}) => {
  const calls = [];
  const npm = (args) => {
    calls.push(args);
    if (args[0] === 'view') {
      const versions = published[args[1]];
      return versions ? { status: 0, stdout: JSON.stringify(versions), stderr: '' } : { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: 'npm error code E404' };
    }
    if (args[0] === 'config') return { status: 0, stdout: `${registry}\n`, stderr: '' };
    if (args[0] === 'version') writeFileSync(join(folder, 'package.json'), 'changed by npm');
    return args[0] === 'publish' && args[2] === refuses ? { status: 1, stdout: '', stderr: 'npm error code E409' } : { status: 0, stdout: '', stderr: '' };
  };
  return { npm, callsOf: (command) => calls.filter(([name]) => name === command) };
};

const contentOfTheManifests = () => ['package.json', 'package-lock.json', ...workspaceFoldersOf(folder).map((path) => join(path, 'package.json'))].map((file) => readFileSync(join(folder, file), 'utf8'));

test('PKG-066 the counter starts at 0 and goes on from the highest snapshot of the same version', () => {
  const next = (...published) => nextSnapshotOf('1.4.0-SNAPSHOT', published);
  assert.equal(next(), '1.4.0-SNAPSHOT.0');
  assert.equal(next('1.3.0', '1.4.0', '1.5.0-SNAPSHOT.8', '1.4.0-snapshot.7'), '1.4.0-SNAPSHOT.0');
  assert.equal(next('1.4.0-SNAPSHOT.9', '1.4.0-SNAPSHOT.10', '1.4.0-SNAPSHOT.2'), '1.4.0-SNAPSHOT.11');
});

test('PKG-066 every public package gets the counter after the highest one of all of them, in the order of the build', () => {
  const { npm, callsOf } = npmWith({ '@acme/bc-types': ['1.4.0-SNAPSHOT.0', '1.4.0-SNAPSHOT.3'], '@acme/bc-theme': '1.4.0-SNAPSHOT.1' });

  assert.equal(publishSnapshot({ folder, npm }), '1.4.0-SNAPSHOT.4');

  assert.deepEqual(callsOf('version').map((args) => args[1]), ['1.4.0-SNAPSHOT.4']);
  assert.deepEqual(callsOf('publish'), packagesInTheOrderOfTheBuild.map((name) => ['publish', '--workspace', `packages/${name}`, '--tag', 'snapshot']));
  assert.deepEqual(callsOf('unpublish'), []);
});

test('PKG-077 latest stays on a release, and moves with the snapshots of a package which has no release', () => {
  const { npm, callsOf } = npmWith({ '@acme/bc-types': ['1.3.0', '1.4.0-SNAPSHOT.0'], '@acme/bc-theme': ['1.4.0-SNAPSHOT.0'] });
  publishSnapshot({ folder, npm });
  const moved = callsOf('dist-tag').map(([, , version, tag]) => `${version} ${tag}`);
  assert.equal(moved.length, packagesInTheOrderOfTheBuild.length - 1);
  assert.ok(moved.includes('@acme/bc-theme@1.4.0-SNAPSHOT.1 latest'));
  assert.ok(!moved.some((call) => call.startsWith('@acme/bc-types@')));
});

test('PKG-077 latest never moves on npmjs.com, which is also the registry of a scope without one', () => {
  for (const registry of ['https://registry.npmjs.org/', 'undefined']) {
    const { npm, callsOf } = npmWith({}, { registry });
    publishSnapshot({ folder, npm });
    assert.equal(callsOf('publish').length, packagesInTheOrderOfTheBuild.length);
    assert.deepEqual(callsOf('dist-tag'), [], registry);
  }
});

test('PKG-066 the files hold what they held before, also after a publish which failed', () => {
  const before = contentOfTheManifests();
  publishSnapshot({ folder, npm: npmWith({}).npm });
  assert.deepEqual(contentOfTheManifests(), before);

  const { npm, callsOf } = npmWith({}, { refuses: 'packages/bc-module-host' });
  assert.throws(() => publishSnapshot({ folder, npm }), /@acme\/bc-module-host@1\.4\.0-SNAPSHOT\.0 was not published/);
  assert.equal(callsOf('publish').length, 3);
  assert.deepEqual(contentOfTheManifests(), before);
});

test('PKG-066 a registry which does not answer stops the script before anything is published', () => {
  const npm = () => ({ status: 1, stdout: '', stderr: 'npm error code ECONNREFUSED' });
  assert.throws(() => publishSnapshot({ folder, npm }), /docker compose up -d/);
});

test('PKG-066 a snapshot is published by publish:snapshot only, any other version by publish:release only', () => {
  const { npm, callsOf } = npmWith({});
  assert.throws(() => publishRelease({ folder, npm }), /npm run publish:snapshot/);
  setVersion('1.4.0', { folder, install: false });
  assert.throws(() => publishSnapshot({ folder, npm }), /npm run publish:release/);
  assert.deepEqual(callsOf('publish'), []);
});

test('PKG-066 a release gets the dist-tag latest, a version with a pre-release part next', () => {
  for (const [version, tag] of [['1.4.0', 'latest'], ['1.4.0-snapshot.7', 'next']]) {
    setVersion(version, { folder, install: false });
    const { npm, callsOf } = npmWith({});
    publishRelease({ folder, npm });
    assert.deepEqual(callsOf('version'), []);
    assert.deepEqual(callsOf('publish'), packagesInTheOrderOfTheBuild.map((name) => ['publish', '--workspace', `packages/${name}`, '--tag', tag]));
  }
});

test('PKG-066 both scripts build before they publish', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['publish:snapshot'], 'npm run build && node scripts/publish-snapshot.mjs');
  assert.equal(scripts['publish:release'], 'npm run build && node scripts/publish-release.mjs');
});

test('PKG-067 only the scope of the cockpit points to the local registry, with a token which is no secret', () => {
  const settings = read('.npmrc').split('\n').filter((line) => line && !line.startsWith('#'));
  assert.deepEqual(settings, ['@acme:registry=http://localhost:4873/', '//localhost:4873/:_authToken=local-only']);
});

test('PKG-078 the local registry is open on this machine only, so nobody else in the network can publish to it', () => {
  const { services } = yaml.load(read('docker-compose.yaml'));
  assert.deepEqual(services.verdaccio.ports, ['127.0.0.1:4873:4873']);
});

test('PKG-076 the local registry keeps the scope for itself, takes a publish without a login and never unpublishes', () => {
  const { services, volumes } = yaml.load(read('docker-compose.yaml'));
  assert.match(services.verdaccio.image, /^verdaccio\/verdaccio:6\.\d+\.\d+$/);
  assert.ok(services.verdaccio.volumes.includes('verdaccio-storage:/verdaccio/storage'));
  assert.ok('verdaccio-storage' in volumes);
  const { uplinks, packages } = yaml.load(read('verdaccio/config.yaml'));
  assert.equal(uplinks.npmjs.url, 'https://registry.npmjs.org/');
  assert.deepEqual(packages, {
    '@acme/*': { access: '$all', publish: '$all', unpublish: 'nobody' },
    '**': { access: '$all', proxy: 'npmjs' },
  });
});
