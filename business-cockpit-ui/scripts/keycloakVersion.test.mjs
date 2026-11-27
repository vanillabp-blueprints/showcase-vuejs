import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const backend = new URL('../../business-cockpit-backend/', import.meta.url);
const image = /quay\.io\/keycloak\/keycloak:([^"'\s]+)/;
const tagIn = (file) => readFileSync(new URL(file, backend), 'utf8').match(image)?.[1];
const compose = tagIn('docker-compose.yaml');
const testsFolder = 'application/src/test/java/com/acme/cockpit/';
const tagsOfTests = readdirSync(new URL(testsFolder, backend), { recursive: true })
  .filter((name) => name.endsWith('.java'))
  .map((name) => ({ name, tag: tagIn(testsFolder + name) }))
  .filter(({ tag }) => tag);

// Q-DRAFT-KEYCLOAK-VERSION: the newest release tag, checked on 2026-11-27 (GitHub releases of keycloak/keycloak).
const newestChecked = [26, 8, 2];

test('docker-compose.yaml, the login test and every other test with a Keycloak container name the same tag', () => {
  assert.ok(compose, 'no tag in docker-compose.yaml');
  assert.ok(tagsOfTests.some(({ name }) => name.endsWith('ALoginAtKeycloakTest.java')));
  for (const { name, tag } of tagsOfTests) assert.equal(tag, compose, name);
});

test('the Keycloak tag is a release (no latest, nightly or release candidate) and not older than the one last checked', () => {
  assert.match(compose, /^\d+\.\d+\.\d+$/);
  const parts = compose.split('.').map(Number);
  const older = parts.some((part, index) => parts.slice(0, index).every((before, i) => before === newestChecked[i]) && part < newestChecked[index]);
  assert.equal(older, false, `${compose} is older than ${newestChecked.join('.')}`);
});
