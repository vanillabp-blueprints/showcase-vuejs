// Publishes a snapshot of every public package with the next counter, such as 1.4.0-SNAPSHOT.7, and the dist-tag snapshot.
// "npm run publish:snapshot" builds first. Afterwards the types jar of the same snapshot goes into the local Maven repository.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';
import { installJarsOfThisRepository } from '../jars/publish-jars.mjs';
import { npmIn, publicPackagesOf, publishPackage, refuseWhatIsNotBuilt, repositoryRoot, versionOf, workspaceFoldersOf } from './npm-packages.mjs';

// A registry which does not know the package answers E404. npm prints a single version without a list around it.
const publishedVersionsOf = (npm, name) => {
  const { status, stdout, stderr } = npm(['view', name, 'versions', '--json']);
  if (status === 0) return stdout.trim() === '' ? [] : [JSON.parse(stdout)].flat();
  if (`${stdout}${stderr}`.includes('E404')) return [];
  throw new Error(`The registry did not say which versions of ${name} it has. Is it running? The local one starts with "docker compose up -d".\n${stderr}`);
};

/** The highest counter over all packages keeps them on one version, also after a run which stopped half way. */
export const nextSnapshotOf = (version, publishedVersions) => {
  const newest = publishedVersions
    .filter((published) => published.startsWith(`${version}.`) && /^\d+$/.test(published.slice(version.length + 1)))
    .sort(semver.rcompare)[0];
  return `${version}.${newest === undefined ? 0 : semver.prerelease(newest)[1] + 1}`;
};

// Without a registry for its scope in .npmrc a package goes to npmjs.com, and npm answers "undefined".
const publishesToNpmjs = (npm, name) => {
  const registry = npm(['config', 'get', `${name.split('/')[0]}:registry`]).stdout.trim();
  return !URL.canParse(registry) || /(^|\.)npmjs\.(org|com)$/.test(new URL(registry).hostname);
};

// A registry gives the first version of a package the dist-tag latest, also when that is a snapshot, and npm prefers the
// version with latest whenever a range takes it. So the second snapshot would never be installed. As long as a package has
// no other version than snapshots, latest moves along. That is for a registry of the project itself. On npmjs.com everybody
// who names no version gets latest, so there this script never touches it.
const moveLatestAlong = (npm, name, snapshot, publishedVersions) => {
  if (publishesToNpmjs(npm, name) || publishedVersions.some((version) => !version.includes('-SNAPSHOT.'))) return;
  const { status, stderr } = npm(['dist-tag', 'add', `${name}@${snapshot}`, 'latest']);
  if (status !== 0) throw new Error(`${name}@${snapshot} is published, but the dist-tag latest did not move to it.\n${stderr}`);
};

export const publishSnapshot = ({ folder = repositoryRoot, npm = npmIn(folder) } = {}) => {
  const version = versionOf(folder);
  if (!version.endsWith('-SNAPSHOT')) {
    throw new Error(`${version} is no snapshot. Publish it with "npm run publish:release", or set a version such as 1.4.0-SNAPSHOT with "npm run set-version".`);
  }
  const packages = publicPackagesOf(folder);
  refuseWhatIsNotBuilt(folder, packages);
  const publishedVersions = new Map(packages.map(({ name }) => [name, publishedVersionsOf(npm, name)]));
  const snapshot = nextSnapshotOf(version, [...publishedVersions.values()].flat());

  const changedFiles = ['package.json', 'package-lock.json', ...workspaceFoldersOf(folder).map((path) => join(path, 'package.json'))].map((file) => join(folder, file));
  const before = changedFiles.map((file) => [file, readFileSync(file)]);
  try {
    const { status, stderr } = npm(['version', snapshot, '--no-git-tag-version', '--workspaces', '--no-workspaces-update']);
    if (status !== 0) throw new Error(`npm did not set the version ${snapshot}.\n${stderr}`);
    for (const one of packages) {
      publishPackage(npm, one, snapshot, 'snapshot');
      moveLatestAlong(npm, one.name, snapshot, publishedVersions.get(one.name));
    }
  } finally {
    for (const [file, content] of before) writeFileSync(file, content);
  }
  return snapshot;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  publishSnapshot();
  installJarsOfThisRepository();
}
