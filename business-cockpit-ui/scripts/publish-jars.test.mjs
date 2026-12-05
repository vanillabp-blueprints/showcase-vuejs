// PKG-011: the upload script puts jar, pom and their checksums into a Maven repository with PUT.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { startLocalMavenRepository } from '../jars/local-maven-repository.mjs';
import { publishJars } from '../jars/publish-jars.mjs';

const uiJar = { group: 'com.acme', artifact: 'business-cockpit-ui' };
const credentials = { username: 'publisher', password: 'secret' };

let repository;
let storage;

function jarsOfVersion(version) {
  const folder = mkdtempSync(join(tmpdir(), 'jars-'));
  writeFileSync(join(folder, `${uiJar.artifact}-${version}.jar`), `jar of ${version}`);
  writeFileSync(join(folder, `${uiJar.artifact}-${version}.pom`), `pom of ${version}`);
  return folder;
}

function publish(version, overrides = {}) {
  return publishJars({
    repositoryUrl: repository.url,
    ...credentials,
    jarsFolder: jarsOfVersion(version),
    version,
    uiJar,
    ...overrides,
  });
}

beforeEach(async () => {
  storage = mkdtempSync(join(tmpdir(), 'repository-'));
  repository = await startLocalMavenRepository({ folder: storage, ...credentials });
});

afterEach(() => repository.close());

test('PKG-011 jar and pom arrive with all four checksums at the path of a Maven repository', async () => {
  await publish('1.4.0');

  const folder = join(storage, 'com/acme/business-cockpit-ui/1.4.0');
  const base = 'business-cockpit-ui-1.4.0';
  assert.deepEqual(
    readdirSync(folder).sort(),
    ['jar', 'pom'].flatMap((type) => [`${base}.${type}`, ...['md5', 'sha1', 'sha256', 'sha512'].map((c) => `${base}.${type}.${c}`)]).sort(),
  );
  const checksumOfJar = createHash('sha256').update('jar of 1.4.0').digest('hex');
  assert.equal(readFileSync(join(folder, `${base}.jar.sha256`), 'utf8'), checksumOfJar);
  assert.equal(readFileSync(join(folder, `${base}.pom.md5`), 'utf8'), createHash('md5').update('pom of 1.4.0').digest('hex'));
});

test('PKG-011 a version that ends in -SNAPSHOT is not uploaded', async () => {
  await assert.rejects(publish('1.4.0-SNAPSHOT'), /SNAPSHOT/);
  assert.deepEqual(readdirSync(storage), []);
});

test('PKG-011 a try-out version like 1.4.0-snapshot.7 is a release version and is uploaded', async () => {
  await publish('1.4.0-snapshot.7');
  assert.equal(readdirSync(join(storage, 'com/acme/business-cockpit-ui/1.4.0-snapshot.7')).length, 10);
});

test('PKG-011 a release that is already there is not overwritten', async () => {
  await publish('1.4.0');
  const folder = join(storage, 'com/acme/business-cockpit-ui/1.4.0');
  const before = readFileSync(join(folder, 'business-cockpit-ui-1.4.0.jar'), 'utf8');

  await assert.rejects(
    publish('1.4.0', { jarsFolder: (() => { const other = jarsOfVersion('1.4.0'); writeFileSync(join(other, 'business-cockpit-ui-1.4.0.jar'), 'changed'); return other; })() }),
    /already/,
  );
  assert.equal(readFileSync(join(folder, 'business-cockpit-ui-1.4.0.jar'), 'utf8'), before);
});

test('PKG-011 wrong credentials stop the upload', async () => {
  await assert.rejects(publish('1.5.0', { password: 'wrong' }), /401/);
  assert.deepEqual(readdirSync(storage), []);
});

test('PKG-011 a repository without credentials takes the upload without them', async () => {
  const openFolder = mkdtempSync(join(tmpdir(), 'open-'));
  const open = await startLocalMavenRepository({ folder: openFolder });
  try {
    await publish('1.6.0', { repositoryUrl: open.url, username: undefined, password: undefined });
    assert.ok(existsSync(join(openFolder, 'com/acme/business-cockpit-ui/1.6.0/business-cockpit-ui-1.6.0.jar')));
  } finally {
    await open.close();
  }
});
