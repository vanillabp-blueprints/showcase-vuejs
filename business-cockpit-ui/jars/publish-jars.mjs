// Uploads the UI jar and the types jar from build/jars into a Maven repository with HTTP PUT. The address and the
// credentials come from the environment, see the end of this file; without a user name the script sends no credentials.
// A release is uploaded once and a -SNAPSHOT version never.
//   node jars/publish-jars.mjs           uploads a release
//   node jars/publish-jars.mjs --local   installs the types jar of a snapshot into the local Maven repository
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installSnapshot } from './local-snapshot.mjs';
import { checksumsOf, isThere, pathOfFile, put } from './maven-repository.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function refuseASnapshot(version) {
  if (version.endsWith('-SNAPSHOT')) {
    throw new Error(`${version} is a SNAPSHOT: only release versions are uploaded. "npm run publish:snapshot" installs a snapshot on this machine, "npm run set-version" sets a release version.`);
  }
}

async function refuseAnExistingRelease({ repositoryUrl, version, ...credentials }, artifact) {
  const path = pathOfFile(artifact, version, '.jar');
  if (await isThere(repositoryUrl, path, credentials)) {
    throw new Error(`${path} is already in the repository. A release is never overwritten; use a new version.`);
  }
}

async function uploadWithChecksums({ repositoryUrl, jarsFolder, version, ...credentials }, artifact, ending) {
  const path = pathOfFile(artifact, version, ending);
  const content = readFileSync(join(jarsFolder, `${artifact.artifact}-${version}${ending}`));
  await put(repositoryUrl, path, content, credentials);
  for (const [extension, checksum] of Object.entries(checksumsOf(content))) {
    await put(repositoryUrl, `${path}.${extension}`, checksum, credentials);
  }
}

/** Each of the `artifacts` has its coordinates and the endings of its files. */
export async function publishJars({ artifacts, ...options }) {
  refuseASnapshot(options.version);
  // Every jar is asked for before the first upload, so a refused release leaves nothing half done.
  for (const artifact of artifacts) await refuseAnExistingRelease(options, artifact);
  for (const artifact of artifacts) {
    for (const ending of artifact.endings) await uploadWithChecksums(options, artifact, ending);
    console.log(`uploaded ${artifact.artifact} ${options.version} into ${options.repositoryUrl}`);
  }
}

const readJson = (file) => JSON.parse(readFileSync(resolve(repositoryRoot, file), 'utf8'));
const jarsFolder = resolve(repositoryRoot, 'build/jars');

function artifactsOfThisRepository() {
  const { uiJar, typesJar } = readJson('cockpit.json');
  return { uiJar: { ...uiJar, endings: ['.jar', '.pom'] }, typesJar: { ...typesJar, endings: ['.jar', '.pom', '-sources.jar'] } };
}

/** The backend takes no UI jar, because the nginx image serves the user interface. So only the types jar is installed. */
export function installJarsOfThisRepository() {
  installSnapshot({
    localRepository: join(homedir(), '.m2/repository'),
    jarsFolder,
    version: readJson('package.json').version,
    artifact: artifactsOfThisRepository().typesJar,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--local')) {
    installJarsOfThisRepository();
  } else {
    await publishJars({
      repositoryUrl: process.env.MAVEN_REPOSITORY_URL ?? 'http://127.0.0.1:8082/',
      username: process.env.MAVEN_REPOSITORY_USERNAME,
      password: process.env.MAVEN_REPOSITORY_PASSWORD,
      jarsFolder,
      version: readJson('package.json').version,
      artifacts: Object.values(artifactsOfThisRepository()),
    });
  }
}
