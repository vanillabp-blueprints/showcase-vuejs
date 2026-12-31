// What publish-snapshot.mjs and publish-release.mjs share: which packages of the workspaces are published, in which
// order, and how npm is called. npm takes the registry of the scope from the .npmrc of this folder.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const repositoryRoot = resolve(import.meta.dirname, '..');

export const readManifest = (file) => JSON.parse(readFileSync(file, 'utf8'));

export const versionOf = (folder) => readManifest(join(folder, 'package.json')).version;

// A workspace pattern is a folder, or a folder name with a trailing star such as packages/bc-dev-shell-*.
const foldersOfPattern = (folder, pattern) => {
  if (!pattern.endsWith('*')) return [pattern];
  const prefix = pattern.slice(0, -1);
  const parent = prefix.slice(0, prefix.lastIndexOf('/') + 1);
  return readdirSync(join(folder, parent)).filter((name) => `${parent}${name}`.startsWith(prefix)).sort().map((name) => `${parent}${name}`);
};

export const workspaceFoldersOf = (folder) =>
  readManifest(join(folder, 'package.json')).workspaces.flatMap((pattern) => foldersOfPattern(folder, pattern));

// The list of the workspaces is the order of the build, and each package stands in it after the ones it depends on.
export const publicPackagesOf = (folder) =>
  workspaceFoldersOf(folder)
    .map((path) => ({ path, ...readManifest(join(folder, path, 'package.json')) }))
    .filter((manifest) => !manifest.private)
    .map(({ path, name, files = [] }) => ({ path, name, files }));

export const refuseWhatIsNotBuilt = (folder, packages) => {
  for (const { path, name, files } of packages) {
    const missing = files.filter((file) => !existsSync(join(folder, path, file)));
    if (missing.length > 0) throw new Error(`${name} is not built: ${missing.join(', ')} is missing in ${path}. Run "npm run build" first.`);
  }
};

/** Calls npm in `folder` and gives back its exit code and what it wrote. */
export const npmIn = (folder) => (args) => {
  const { status, stdout, stderr } = spawnSync('npm', args, { cwd: folder, encoding: 'utf8' });
  return { status, stdout, stderr };
};

export const publishPackage = (npm, { path, name }, version, tag) => {
  const { status, stderr } = npm(['publish', '--workspace', path, '--tag', tag]);
  if (status !== 0) {
    throw new Error(`${name}@${version} was not published. A registry keeps a published version for good, and the local one runs only after "docker compose up -d".\n${stderr}`);
  }
  console.log(`published ${name}@${version} with the dist-tag ${tag}`);
};
