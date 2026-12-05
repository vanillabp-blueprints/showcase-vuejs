// Writes one version into the root, every workspace and the dependencies between the workspaces,
// then lets npm bring the lock file along.
//   node scripts/set-version.mjs 1.2.3
import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const semanticVersion = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const dependencySections = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

const readManifest = async (file) => JSON.parse(await readFile(file, 'utf8'));
const writeManifest = (file, manifest) => writeFile(file, JSON.stringify(manifest, null, 2) + '\n');

// A workspace pattern is a folder, or a folder name with a trailing star such as packages/bc-dev-shell-*.
const foldersOfPattern = async (folder, pattern) => {
  if (!pattern.endsWith('*')) return [pattern];
  const prefix = pattern.slice(0, -1);
  const parent = prefix.slice(0, prefix.lastIndexOf('/') + 1);
  const names = await readdir(join(folder, parent));
  return names.filter((name) => `${parent}${name}`.startsWith(prefix)).map((name) => `${parent}${name}`);
};

const workspaceFolders = async (folder) => {
  const root = await readManifest(join(folder, 'package.json'));
  const folders = [];
  for (const pattern of root.workspaces) folders.push(...(await foldersOfPattern(folder, pattern)));
  return folders;
};

const withVersion = (manifest, version, workspaceNames) => {
  manifest.version = version;
  for (const section of dependencySections) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (workspaceNames.has(name)) manifest[section][name] = version;
    }
  }
  return manifest;
};

export const setVersion = async (version, { folder = join(import.meta.dirname, '..'), install = true } = {}) => {
  if (!semanticVersion.test(version)) throw new Error(`"${version}" is not a semantic version`);
  const files = ['package.json', ...(await workspaceFolders(folder)).map((workspace) => join(workspace, 'package.json'))];
  const manifests = new Map();
  for (const file of files) manifests.set(file, await readManifest(join(folder, file)));
  const workspaceNames = new Set([...manifests.values()].map((manifest) => manifest.name));
  for (const [file, manifest] of manifests) {
    await writeManifest(join(folder, file), withVersion(manifest, version, workspaceNames));
  }
  if (install) execFileSync('npm', ['install', '--package-lock-only'], { cwd: folder, stdio: 'inherit' });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await setVersion(process.argv[2] ?? '');
