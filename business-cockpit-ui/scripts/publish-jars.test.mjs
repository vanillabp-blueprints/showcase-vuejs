// PKG-011, PKG-074: the upload script puts the jars, their poms and checksums into a Maven repository with PUT, and a
// snapshot goes into the local Maven repository.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { startLocalMavenRepository } from '../jars/local-maven-repository.mjs';
import { installSnapshot } from '../jars/local-snapshot.mjs';
import { publishJars } from '../jars/publish-jars.mjs';

const uiJar = { group: 'com.acme', artifact: 'business-cockpit-ui', endings: ['.jar', '.pom'] };
const typesJar = { group: 'com.acme', artifact: 'business-cockpit-ui-types', endings: ['.jar', '.pom', '-sources.jar'] };
const credentials = { username: 'publisher', password: 'secret' };

let repository;
let storage;

function jarsOfVersion(version) {
  const folder = mkdtempSync(join(tmpdir(), 'jars-'));
  for (const { artifact, endings } of [uiJar, typesJar]) {
    for (const ending of endings) writeFileSync(join(folder, `${artifact}-${version}${ending}`), `${ending} of ${version}`);
  }
  return folder;
}

function publish(version, overrides = {}) {
  return publishJars({
    repositoryUrl: repository.url,
    ...credentials,
    jarsFolder: jarsOfVersion(version),
    version,
    artifacts: [uiJar, typesJar],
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
  const checksumOfJar = createHash('sha256').update('.jar of 1.4.0').digest('hex');
  assert.equal(readFileSync(join(folder, `${base}.jar.sha256`), 'utf8'), checksumOfJar);
  assert.equal(readFileSync(join(folder, `${base}.pom.md5`), 'utf8'), createHash('md5').update('.pom of 1.4.0').digest('hex'));
});

test('PKG-074 the types jar arrives with its sources jar and its pom, each with the four checksums', async () => {
  await publish('1.4.0');
  const base = 'business-cockpit-ui-types-1.4.0';
  assert.deepEqual(
    readdirSync(join(storage, 'com/acme/business-cockpit-ui-types/1.4.0')).sort(),
    typesJar.endings.flatMap((ending) => ['', '.md5', '.sha1', '.sha256', '.sha512'].map((checksum) => base + ending + checksum)).sort(),
  );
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

test('PKG-011 when one of the jars is there already, none is uploaded', async () => {
  await publish('1.4.0', { artifacts: [typesJar] });
  await assert.rejects(publish('1.4.0'), /business-cockpit-ui-types.*already/);
  assert.equal(existsSync(join(storage, 'com/acme/business-cockpit-ui')), false);
});

const install = (localRepository, version, now) => installSnapshot({ localRepository, jarsFolder: jarsOfVersion(version), version, artifact: typesJar, now });

test('PKG-074 a snapshot lies in the local Maven repository as "mvn install" leaves it', () => {
  const localRepository = mkdtempSync(join(tmpdir(), 'm2-'));
  install(localRepository, '1.4.0-SNAPSHOT', new Date('2026-12-31T23:59:58.123Z'));

  const folderOfAllVersions = join(localRepository, 'com/acme/business-cockpit-ui-types');
  const folder = join(folderOfAllVersions, '1.4.0-SNAPSHOT');
  const base = 'business-cockpit-ui-types-1.4.0-SNAPSHOT';
  assert.deepEqual(readdirSync(folder).sort(), ['_remote.repositories', `${base}-sources.jar`, `${base}.jar`, `${base}.pom`, 'maven-metadata-local.xml'].sort());
  assert.equal(readFileSync(join(folder, `${base}.jar`), 'utf8'), '.jar of 1.4.0-SNAPSHOT');
  assert.equal(readFileSync(join(folder, '_remote.repositories'), 'utf8'), `${base}.jar>=\n${base}.pom>=\n${base}-sources.jar>=\n`);
  const metadata = readFileSync(join(folder, 'maven-metadata-local.xml'), 'utf8');
  assert.match(metadata, /<localCopy>true<\/localCopy>/);
  assert.match(metadata, /<lastUpdated>20261231235958<\/lastUpdated>/);
  assert.equal(metadata.match(/<snapshotVersion>/g).length, 3);
  assert.match(metadata, /<classifier>sources<\/classifier>\s*<extension>jar<\/extension>/);
});

test('PKG-074 the list of the installed versions keeps the ones it has', () => {
  const localRepository = mkdtempSync(join(tmpdir(), 'm2-'));
  for (const version of ['1.4.0-SNAPSHOT', '1.4.1-SNAPSHOT', '1.4.0-SNAPSHOT']) install(localRepository, version);
  const list = readFileSync(join(localRepository, 'com/acme/business-cockpit-ui-types/maven-metadata-local.xml'), 'utf8');
  assert.deepEqual([...list.matchAll(/<version>(.*)<\/version>/g)].map((match) => match[1]), ['1.4.0-SNAPSHOT', '1.4.1-SNAPSHOT']);
});

test('PKG-074 a release does not go into the local Maven repository', () => {
  const localRepository = mkdtempSync(join(tmpdir(), 'm2-'));
  assert.throws(() => install(localRepository, '1.4.0'), /no snapshot/);
  assert.deepEqual(readdirSync(localRepository), []);
});
