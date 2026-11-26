import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  authorizationHeaders,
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
  assert.equal(repositoryFor(cockpit, '0.9.0-SNAPSHOT'), cockpit.snapshotRepository);
  assert.equal(repositoryFor(cockpit, '1.0.0'), cockpit.releaseRepository);
});

test('PKG-019 a snapshot takes the newest jar its metadata lists', () => {
  const metadata = `<metadata><versioning><snapshotVersions>
    <snapshotVersion><extension>pom</extension><value>0.9.0-20261125.144742-154</value></snapshotVersion>
    <snapshotVersion><extension>jar</extension><value>0.9.0-20261125.144742-154</value></snapshotVersion>
  </snapshotVersions></versioning></metadata>`;
  assert.equal(newestJarFileName('business-cockpit', metadata), 'business-cockpit-0.9.0-20261125.144742-154.jar');
});

test('PKG-019 no token is sent unless the interview names a variable and the variable is set', () => {
  assert.deepEqual(authorizationHeaders(cockpit, { SECRET: 'abc' }), {});
  const withLogin = { ...cockpit, tokenEnvironmentVariable: 'SECRET' };
  assert.deepEqual(authorizationHeaders(withLogin, {}), {});
  assert.deepEqual(authorizationHeaders(withLogin, { SECRET: 'abc' }), { Authorization: 'Bearer abc' });
});
