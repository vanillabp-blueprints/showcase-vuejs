// PKG-072, PKG-075: the types jar which "npm run build:jars" leaves in build/jars. What lies in the class file is proven by
// jars/types-jar.test.mjs, a file of the skill.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { unzipSync } from 'fflate';

const root = resolve(import.meta.dirname, '..');
const read = (file) => readFileSync(join(root, file));
const { version } = JSON.parse(read('package.json'));
const baseName = `build/jars/business-cockpit-ui-types-${version}`;
const skip = !existsSync(join(root, `${baseName}.jar`)) && 'build/jars holds no types jar yet, run "npm run build:jars"';

test('PKG-072 the types jar holds the class in the package of the interview, the sources jar its source', { skip }, () => {
  const classFile = unzipSync(read(`${baseName}.jar`))['com/acme/cockpit/ui/UiUriTypes.class'];
  const source = Buffer.from(unzipSync(read(`${baseName}-sources.jar`))['com/acme/cockpit/ui/UiUriTypes.java']).toString();
  const names = JSON.parse(read('packages/bc-types/ui-uri-types.json')).map(({ name }) => name);
  assert.ok(names.includes('EXTERNAL'));
  for (const name of names) assert.match(source, new RegExp(`public static final String ${name} = "${name}";`));
  assert.doesNotMatch(source + Buffer.from(classFile).toString('latin1'), /vanillabp/i);
});

test('PKG-072 the pom has the coordinates of the interview, the version of this repository and no dependency', { skip }, () => {
  const pom = read(`${baseName}.pom`).toString();
  assert.match(pom, new RegExp(`<groupId>com.acme</groupId>\\s*<artifactId>business-cockpit-ui-types</artifactId>\\s*<version>${version}</version>`));
  assert.doesNotMatch(pom, /dependenc/);
});

test('PKG-075 the README names the order of a release and says why the types jar is built here', () => {
  const readme = read('README.md').toString().split('## The order of a release\n')[1];
  assert.match(readme, /user interface decides which values/);
  const places = ['1. The cockpit', '2. The user interface', '3. The backend and the workflow modules'].map((step) => readme.indexOf(step));
  assert.ok(places.every((place, index) => place > (places[index - 1] ?? -1)), `the steps are in the order of a release: ${places}`);
});
