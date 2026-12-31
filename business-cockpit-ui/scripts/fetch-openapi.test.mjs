import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  authorizationHeaders,
  bpmsApiUrlOf,
  jarFileUrl,
  newestJarFileName,
  repositoryFor,
} from './fetch-openapi.mjs';

const cockpit = {
  group: 'io.vanillabp.businesscockpit',
  releaseRepository: 'https://repo.example/releases/',
  snapshotRepository: 'https://repo.example/snapshots/',
  tokenEnvironmentVariable: null,
};

test('PKG-019 a jar lies at the path of a Maven repository', () => {
  assert.equal(
    jarFileUrl('https://repo.example/releases/', 'io.vanillabp.businesscockpit', 'business-cockpit', '1.0.0', 'business-cockpit-1.0.0.jar'),
    'https://repo.example/releases/io/vanillabp/businesscockpit/business-cockpit/1.0.0/business-cockpit-1.0.0.jar',
  );
});

test('PKG-019 a snapshot version is read from the snapshot repository, a release from the release repository', () => {
  assert.equal(repositoryFor(cockpit, '1.0.0-SNAPSHOT'), cockpit.snapshotRepository);
  assert.equal(repositoryFor(cockpit, '1.0.0'), cockpit.releaseRepository);
});

test('PKG-019 a snapshot takes the newest jar its metadata lists', () => {
  const metadata = `<metadata><versioning><snapshotVersions>
    <snapshotVersion><extension>pom</extension><value>1.0.0-20261127.111134-11</value></snapshotVersion>
    <snapshotVersion><extension>jar</extension><value>1.0.0-20261127.111134-11</value></snapshotVersion>
  </snapshotVersions></versioning></metadata>`;
  assert.equal(newestJarFileName('business-cockpit', metadata), 'business-cockpit-1.0.0-20261127.111134-11.jar');
});

test('PKG-070 the file of the BPMS API comes from the release tag of the cockpit version', () => {
  const bpmsApi = 'https://git.example/{version}/v1_1.yaml';
  assert.equal(bpmsApiUrlOf({ bpmsApi, version: '1.0.0' }), 'https://git.example/1.0.0/v1_1.yaml');
  assert.equal(bpmsApiUrlOf({ bpmsApi, version: '1.1.0-SNAPSHOT' }), 'https://git.example/main/v1_1.yaml');
});

test('PKG-019 no token is sent unless the interview names a variable and the variable is set', () => {
  assert.deepEqual(authorizationHeaders(cockpit, { SECRET: 'abc' }), {});
  const withLogin = { ...cockpit, tokenEnvironmentVariable: 'SECRET' };
  assert.deepEqual(authorizationHeaders(withLogin, {}), {});
  assert.deepEqual(authorizationHeaders(withLogin, { SECRET: 'abc' }), { Authorization: 'Bearer abc' });
});

test('S84 cockpit.json and the backend pom name the same cockpit library version, 1.0.0', () => {
  const file = new URL('../cockpit.json', import.meta.url);
  const pinned = JSON.parse(readFileSync(file, 'utf8')).version;
  const pom = readFileSync(new URL('../../business-cockpit-backend/pom.xml', import.meta.url), 'utf8');
  const inPom = /<business-cockpit.version>([^<]+)<\/business-cockpit.version>/.exec(pom)?.[1];
  assert.equal(pinned, '1.0.0');
  assert.equal(inPom, pinned);
});
