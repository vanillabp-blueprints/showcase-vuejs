// Installs a snapshot into the local Maven repository of the developer, with the files "mvn install" would write. So this
// repository needs no Maven, and Maven and Gradle find the snapshot on the same machine.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { folderOfArtifact, pathOfFile } from './maven-repository.mjs';

const METADATA = 'maven-metadata-local.xml';

// 20261231235959, in UTC.
const mavenTimeOf = (moment) => moment.toISOString().replace(/\D/g, '').slice(0, 14);

function snapshotVersionOf(version, updated, ending) {
  const [, classifier, extension] = /^(?:-(\w+))?\.(\w+)$/.exec(ending);
  const classifierLine = classifier ? `\n        <classifier>${classifier}</classifier>` : '';
  return `      <snapshotVersion>${classifierLine}
        <extension>${extension}</extension>
        <value>${version}</value>
        <updated>${updated}</updated>
      </snapshotVersion>
`;
}

const metadataOfVersion = ({ group, artifact, endings }, version, updated) => `<?xml version="1.0" encoding="UTF-8"?>
<metadata modelVersion="1.1.0">
  <groupId>${group}</groupId>
  <artifactId>${artifact}</artifactId>
  <version>${version}</version>
  <versioning>
    <snapshot>
      <localCopy>true</localCopy>
    </snapshot>
    <lastUpdated>${updated}</lastUpdated>
    <snapshotVersions>
${endings.map((ending) => snapshotVersionOf(version, updated, ending)).join('')}    </snapshotVersions>
  </versioning>
</metadata>
`;

const metadataOfArtifact = ({ group, artifact }, versions, updated) => `<?xml version="1.0" encoding="UTF-8"?>
<metadata>
  <groupId>${group}</groupId>
  <artifactId>${artifact}</artifactId>
  <versioning>
    <versions>
${versions.map((version) => `      <version>${version}</version>\n`).join('')}    </versions>
    <lastUpdated>${updated}</lastUpdated>
  </versioning>
</metadata>
`;

const versionsListedIn = (file) =>
  existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/<version>([^<]+)<\/version>/g)].map((match) => match[1]) : [];

/** `artifact` has the coordinates and the endings of its files, as they lie in `jarsFolder`. */
export function installSnapshot({ localRepository, jarsFolder, version, artifact, now = new Date() }) {
  if (!version.endsWith('-SNAPSHOT')) {
    throw new Error(`${version} is no snapshot. Only a snapshot goes into the local Maven repository, a release is uploaded with "npm run publish:jars".`);
  }
  const updated = mavenTimeOf(now);
  const folderOfAllVersions = join(localRepository, folderOfArtifact(artifact));
  const folder = join(folderOfAllVersions, version);
  const nameOf = (ending) => `${artifact.artifact}-${version}${ending}`;

  mkdirSync(folder, { recursive: true });
  for (const ending of artifact.endings) copyFileSync(join(jarsFolder, nameOf(ending)), join(localRepository, pathOfFile(artifact, version, ending)));
  writeFileSync(join(folder, METADATA), metadataOfVersion(artifact, version, updated));
  // The empty id after the ">" is the sign for "installed here", so Maven asks no other repository for these files.
  writeFileSync(join(folder, '_remote.repositories'), artifact.endings.map((ending) => `${nameOf(ending)}>=\n`).join(''));

  const listOfVersions = join(folderOfAllVersions, METADATA);
  const versions = [...new Set([...versionsListedIn(listOfVersions), version])];
  writeFileSync(listOfVersions, metadataOfArtifact(artifact, versions, updated));
  console.log(`installed ${artifact.artifact} ${version} into ${localRepository}`);
}
