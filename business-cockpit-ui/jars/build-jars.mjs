// Builds the UI jar from packages/ui/dist, and the types jar with its sources jar from packages/bc-types/ui-uri-types.json.
// A jar is a zip file, so no Java is needed. Spring Boot serves what lies below static/ at the root of the site.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { filesOfTypesJar } from './types-jar.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distFolder = resolve(repositoryRoot, 'packages/ui/dist');
const targetFolder = resolve(repositoryRoot, 'build/jars');
const readJson = (path) => JSON.parse(readFileSync(resolve(repositoryRoot, path), 'utf8'));

function filesBelow(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });
}

function pomOf({ group, artifact }, version) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>${group}</groupId>
  <artifactId>${artifact}</artifactId>
  <version>${version}</version>
  <packaging>jar</packaging>
</project>
`;
}

function filesOfUiJar() {
  const files = { 'META-INF/MANIFEST.MF': new TextEncoder().encode('Manifest-Version: 1.0\r\n\r\n') };
  for (const file of filesBelow(distFolder)) {
    files[`static/${relative(distFolder, file).split('\\').join('/')}`] = readFileSync(file);
  }
  return files;
}

const { version } = readJson('package.json');
const { uiJar, typesJar } = readJson('cockpit.json');

function write(coordinates, jars) {
  const baseName = `${coordinates.artifact}-${version}`;
  for (const [ending, files] of Object.entries(jars)) writeFileSync(join(targetFolder, `${baseName}${ending}.jar`), zipSync(files));
  writeFileSync(join(targetFolder, `${baseName}.pom`), pomOf(coordinates, version));
  console.log(`built ${baseName}.jar`);
}

mkdirSync(targetFolder, { recursive: true });
write(uiJar, { '': filesOfUiJar() });
const { jar, sourcesJar } = filesOfTypesJar({ javaPackage: typesJar.javaPackage, uiUriTypes: readJson('packages/bc-types/ui-uri-types.json') });
write(typesJar, { '': jar, '-sources': sourcesJar });
