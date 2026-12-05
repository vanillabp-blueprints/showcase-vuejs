// S83: the local Verdaccio (compose file, config, npmrc example) and the order of the publish script.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import yaml from 'js-yaml';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const read = (file) => readFileSync(join(root, file), 'utf8');

test('S83 compose file pins a Verdaccio tag, publishes 4873 and keeps the storage in a named volume', () => {
  assert.ok(existsSync(join(root, 'docker-compose.yaml')), 'docker-compose.yaml is missing');
  const compose = yaml.load(read('docker-compose.yaml'));
  const service = Object.values(compose.services).find((s) => s.image?.startsWith('business-cockpit-verdaccio:'));
  assert.ok(service, 'no business-cockpit-verdaccio service');
  assert.match(service.image, /^business-cockpit-verdaccio:\d+\.\d+\.\d+$/, 'a release tag, never latest');
  assert.match(read('docker/verdaccio/Dockerfile'), /^FROM verdaccio\/verdaccio:\d+\.\d+\.\d+$/m, 'the base image is a final release tag');
  assert.ok(service.ports.some((p) => String(p).endsWith('4873:4873')));
  assert.ok(service.volumes.some((v) => /^[a-z-]+:\/verdaccio\/storage$/.test(v)), 'storage is a named volume');
  assert.ok(compose.volumes && Object.keys(compose.volumes).length > 0);
});

test('S83 config holds the sections of the user', () => {
  assert.ok(existsSync(join(root, 'docker/verdaccio/config.yaml')), 'docker/verdaccio/config.yaml is missing');
  const config = yaml.load(read('docker/verdaccio/config.yaml'));
  assert.deepEqual(config.auth, { 'auth-memory': { users: { admin: { name: 'admin', password: 'admin' } } } });
  assert.deepEqual(config.uplinks, { npmjs: { url: 'https://registry.npmjs.org/', cache: false, maxage: '960m' } });
  assert.deepEqual(config.packages, {
    '@vanillabp/*': { access: '$all', publish: '$anonymous', unpublish: '$anonymous' },
    '@*/*': { access: '$all', publish: '$authenticated', unpublish: '$authenticated', proxy: 'npmjs' },
    '**': { access: '$all', publish: '$authenticated', unpublish: '$authenticated', proxy: 'npmjs' },
  });
  assert.match(String(config.listen), /0\.0\.0\.0:4873/);
});

test('S83 npmrc example has the two lines and .npmrc is ignored by Git', () => {
  const example = read('.npmrc.example');
  assert.match(example, /^# \/\/localhost:4873\/:_authToken=fake$/m, 'the token line is there, commented out');
  assert.match(example, /^@acme:registry=http:\/\/localhost:4873\/$/m);
  assert.match(read('.gitignore'), /^\.npmrc$/m);
});

test('S83 publish script orders the packages by dependency and leaves out private ones', async () => {
  assert.ok(existsSync(join(root, 'scripts/publish-npm.mjs')), 'scripts/publish-npm.mjs is missing');
  const { publishOrder } = await import('./publish-npm.mjs');
  const names = (await publishOrder(root)).map((p) => p.name);
  assert.equal(names.includes('@acme/bc-ui'), false);
  assert.equal(names.includes('@acme/bc-e2e-compare'), false);
  assert.equal(names.length, 7);
  const before = (a, b) => assert.ok(names.indexOf(a) < names.indexOf(b), `${a} before ${b}`);
  before('@acme/bc-types', '@acme/bc-module-kit');
  before('@acme/bc-module-kit', '@acme/bc-module-host');
  for (const shell of ['vue', 'react', 'angular']) {
    before('@acme/bc-module-host', `@acme/bc-dev-shell-${shell}`);
    before('@acme/bc-theme', `@acme/bc-dev-shell-${shell}`);
  }
  assert.equal(JSON.parse(read('package.json')).scripts['publish:npm'], 'node scripts/publish-npm.mjs');
});
