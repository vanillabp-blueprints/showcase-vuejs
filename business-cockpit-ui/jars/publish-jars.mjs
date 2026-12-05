// Uploads the UI jar and its pom from build/jars into a Maven repository with HTTP PUT. The address
// and the credentials come from the environment, see the constants below; without a user name the
// script sends no credentials. A release is uploaded once and a -SNAPSHOT version never.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checksumsOf, isThere, pathOfFile, put } from './maven-repository.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE_TYPES = ['jar', 'pom'];

function refuseASnapshot(version) {
  if (version.endsWith('-SNAPSHOT')) {
    throw new Error(`${version} is a SNAPSHOT: only release versions are uploaded. Set a release version with npm run set-version.`);
  }
}

async function refuseAnExistingRelease({ repositoryUrl, version, uiJar, ...credentials }) {
  const path = pathOfFile(uiJar, version, 'jar');
  if (await isThere(repositoryUrl, path, credentials)) {
    throw new Error(`${path} is already in the repository. A release is never overwritten; use a new version.`);
  }
}

async function uploadWithChecksums({ repositoryUrl, jarsFolder, version, uiJar, ...credentials }, type) {
  const path = pathOfFile(uiJar, version, type);
  const content = readFileSync(join(jarsFolder, `${uiJar.artifact}-${version}.${type}`));
  await put(repositoryUrl, path, content, credentials);
  for (const [extension, checksum] of Object.entries(checksumsOf(content))) {
    await put(repositoryUrl, `${path}.${extension}`, checksum, credentials);
  }
}

export async function publishJars(options) {
  refuseASnapshot(options.version);
  await refuseAnExistingRelease(options);
  for (const type of FILE_TYPES) await uploadWithChecksums(options, type);
  console.log(`uploaded ${options.uiJar.artifact} ${options.version} into ${options.repositoryUrl}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(readFileSync(resolve(repositoryRoot, 'package.json'), 'utf8'));
  const { uiJar } = JSON.parse(readFileSync(resolve(repositoryRoot, 'cockpit.json'), 'utf8'));
  await publishJars({
    repositoryUrl: process.env.MAVEN_REPOSITORY_URL ?? 'http://127.0.0.1:8082/',
    username: process.env.MAVEN_REPOSITORY_USERNAME,
    password: process.env.MAVEN_REPOSITORY_PASSWORD,
    jarsFolder: resolve(repositoryRoot, 'build/jars'),
    version,
    uiJar,
  });
}
