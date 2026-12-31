// Writes one version into the root, every workspace and the dependencies between the workspaces,
// then lets npm bring the lock file along.
//   node scripts/set-version.mjs 1.2.3
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';
import { readManifest, repositoryRoot, workspaceFoldersOf } from './npm-packages.mjs';

const dependencySections = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

// The range takes every published snapshot of that version, such as 1.4.0-SNAPSHOT.7, and the release itself.
const requirementOf = (version) =>
  version.endsWith('-SNAPSHOT') ? `>=${version} <${semver.inc(version.replace(/-SNAPSHOT$/, ''), 'patch')}` : version;

const withVersion = (manifest, version, workspaceNames) => {
  manifest.version = version;
  for (const section of dependencySections) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (workspaceNames.has(name)) manifest[section][name] = requirementOf(version);
    }
  }
  return manifest;
};

export const setVersion = (version, { folder = repositoryRoot, install = true } = {}) => {
  if (semver.valid(version) !== version) throw new Error(`"${version}" is not a semantic version`);
  const files = ['package.json', ...workspaceFoldersOf(folder).map((workspace) => join(workspace, 'package.json'))].map((file) => join(folder, file));
  const manifests = files.map((file) => [file, readManifest(file)]);
  const workspaceNames = new Set(manifests.map(([, manifest]) => manifest.name));
  for (const [file, manifest] of manifests) {
    writeFileSync(file, `${JSON.stringify(withVersion(manifest, version, workspaceNames), null, 2)}\n`);
  }
  if (install) execFileSync('npm', ['install', '--package-lock-only'], { cwd: folder, stdio: 'inherit' });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) setVersion(process.argv[2] ?? '');
