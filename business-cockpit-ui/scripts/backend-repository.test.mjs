// BE-019, BE-025, BE-043, BE-045, BE-047: what can be read off the files of the backend repository.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { defaultUsers } from '../e2e/simulator/src/simulator.ts';

const backend = new URL('../../business-cockpit-backend/', import.meta.url);
const read = (file) => readFileSync(new URL(file, backend), 'utf8');

test('BE-045 the backend repository is one project which builds no types jar and reads no npm registry', () => {
  const pom = read('pom.xml');
  assert.doesNotMatch(pom, /<modules>|<parent>|<packaging>pom|ui-uri-types|registry/);
  assert.ok(existsSync(new URL('src/main/java', backend)));
  for (const folder of ['application', 'types']) assert.equal(existsSync(new URL(`${folder}/pom.xml`, backend)), false, folder);
});

test('BE-025 the login takes the starter which is not deprecated, without a version', () => {
  assert.match(read('pom.xml'), /<artifactId>spring-boot-starter-security-oauth2-client<\/artifactId>\s*<\/dependency>/);
});

test('BE-047 the BOMs of Spring Boot and of the cockpit are imported once, and the one of Spring Cloud directly after the one of Spring Boot', () => {
  const imported = [...read('pom.xml').matchAll(/<artifactId>([^<]+)<\/artifactId>\s*<version>[^<]+<\/version>\s*<type>pom<\/type>\s*<scope>import<\/scope>/g)].map((match) => match[1]);
  assert.deepEqual(imported, ['spring-boot-dependencies', 'spring-cloud-dependencies', 'business-cockpit-bom']);
});

test('BE-019 the README names every test user with the groups', () => {
  const rows = read('README.md').split('\n').filter((line) => line.startsWith('| `'));
  for (const { id, groups } of defaultUsers) {
    const row = rows.find((line) => groups.length > 0 && line.split('|')[1].includes(`\`${id}\``) && groups.every((group) => line.includes(`\`${group}\``)));
    if (groups.length > 0) assert.ok(row, `no row names ${id} with ${groups.join(', ')}`);
    else assert.match(read('README.md'), new RegExp(`\\| \`${id}\` \\| none \\|`));
  }
});

test('BE-043 the README names every environment variable of application.yaml', () => {
  const readme = read('README.md');
  const variables = [...read('src/main/resources/config/application.yaml').matchAll(/\$\{([A-Z_]+)/g)].map((match) => match[1]);
  assert.ok(variables.length > 10);
  for (const variable of variables) assert.ok(readme.includes(`\`${variable}\``), variable);
});
