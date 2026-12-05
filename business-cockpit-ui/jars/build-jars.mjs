// Builds the UI jar from packages/ui/dist. A jar is a zip file, and this one holds no class, so
// no Java is needed. Spring Boot serves what lies below static/ at the root of the site.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distFolder = resolve(repositoryRoot, 'packages/ui/dist');
const targetFolder = resolve(repositoryRoot, 'build/jars');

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

const { version } = JSON.parse(readFileSync(resolve(repositoryRoot, 'package.json'), 'utf8'));
const { uiJar } = JSON.parse(readFileSync(resolve(repositoryRoot, 'cockpit.json'), 'utf8'));

const entries = { 'META-INF/MANIFEST.MF': new TextEncoder().encode('Manifest-Version: 1.0\r\n\r\n') };
for (const file of filesBelow(distFolder)) {
  entries[`static/${relative(distFolder, file).split('\\').join('/')}`] = readFileSync(file);
}

mkdirSync(targetFolder, { recursive: true });
const baseName = `${uiJar.artifact}-${version}`;
writeFileSync(join(targetFolder, `${baseName}.jar`), zipSync(entries));
writeFileSync(join(targetFolder, `${baseName}.pom`), pomOf(uiJar, version));
console.log(`built ${baseName}.jar`);
