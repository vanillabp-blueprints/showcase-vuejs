// Loads the OpenAPI files of the pinned cockpit version, so nothing is written by hand and no Java is needed. Three of them
// lie in jars of the Maven repository which cockpit.json names. No released jar holds the file of the BPMS API, which only
// the simulator reads, so that one comes from the release tag on GitHub.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function repositoryFor(cockpit, version) {
  return version.endsWith('-SNAPSHOT') ? cockpit.snapshotRepository : cockpit.releaseRepository;
}

export function jarFileUrl(repository, group, artifact, version, fileName) {
  const groupPath = group.replaceAll('.', '/');
  return `${repository}${groupPath}/${artifact}/${version}/${fileName}`;
}

// A snapshot jar has a time stamp in its name. The metadata file lists the newest one.
export function newestJarFileName(artifact, metadataXml) {
  const jarEntry = /<snapshotVersion>\s*<extension>jar<\/extension>\s*<value>([^<]+)<\/value>/.exec(metadataXml);
  if (!jarEntry) throw new Error(`The snapshot metadata of ${artifact} lists no jar.`);
  return `${artifact}-${jarEntry[1]}.jar`;
}

// A token is sent only where the interview names a variable, and only when it is set.
export function authorizationHeaders(cockpit, environment) {
  const token = cockpit.tokenEnvironmentVariable && environment[cockpit.tokenEnvironmentVariable];
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function download(url, headers) {
  const answer = await fetch(url, { headers });
  if (!answer.ok) throw new Error(`GET ${url} answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

async function jarFileName(cockpit, artifact, headers) {
  if (!cockpit.version.endsWith('-SNAPSHOT')) return `${artifact}-${cockpit.version}.jar`;
  const repository = repositoryFor(cockpit, cockpit.version);
  const metadataUrl = jarFileUrl(repository, cockpit.group, artifact, cockpit.version, 'maven-metadata.xml');
  const metadata = new TextDecoder().decode(await download(metadataUrl, headers));
  return newestJarFileName(artifact, metadata);
}

async function fetchOpenApiFile(cockpit, name, headers) {
  const { artifact, fileInJar } = cockpit[name];
  const repository = repositoryFor(cockpit, cockpit.version);
  const fileName = await jarFileName(cockpit, artifact, headers);
  const jar = await download(jarFileUrl(repository, cockpit.group, artifact, cockpit.version, fileName), headers);
  const content = unzipSync(jar, { filter: (entry) => entry.name === fileInJar })[fileInJar];
  if (!content) throw new Error(`${fileName} has no file ${fileInJar}.`);
  return content;
}

/** A snapshot has no tag, so its file is the one of the branch it is built from. */
export function bpmsApiUrlOf(cockpit) {
  return cockpit.bpmsApi.replace('{version}', cockpit.version.endsWith('-SNAPSHOT') ? 'main' : cockpit.version);
}

async function main() {
  const cockpit = JSON.parse(readFileSync(resolve(repositoryRoot, 'cockpit.json'), 'utf8'));
  const headers = authorizationHeaders(cockpit, process.env);
  const targetFolder = resolve(repositoryRoot, 'build/openapi');
  mkdirSync(targetFolder, { recursive: true });
  for (const [name, target] of [
    ['officialGuiApi', 'official-gui-api'],
    ['cockpitGuiApi', 'cockpit-gui-api'],
    ['devShellSimulatorApi', 'dev-shell-simulator-api'],
  ]) {
    writeFileSync(resolve(targetFolder, `${target}.yaml`), await fetchOpenApiFile(cockpit, name, headers));
    console.log(`loaded ${target}.yaml of cockpit ${cockpit.version}`);
  }
  // Without the headers: a token of the Maven repository is not for GitHub.
  writeFileSync(resolve(targetFolder, 'bpms-api.yaml'), await download(bpmsApiUrlOf(cockpit), {}));
  console.log(`loaded bpms-api.yaml of cockpit ${cockpit.version}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
