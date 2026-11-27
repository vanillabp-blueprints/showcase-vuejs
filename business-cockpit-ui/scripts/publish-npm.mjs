// Publishes every public workspace package into the local Verdaccio, in dependency order, with the versions
// as they are (set a version first with `npm run set-version`).
//   node scripts/publish-npm.mjs               publish
//   node scripts/publish-npm.mjs --unpublish   remove those versions again (reverse order)
// NPM_REGISTRY_URL changes the registry (default http://localhost:4873). Build first: `npm run build`.
// The token `fake` of .npmrc only makes npm send a token. Verdaccio takes a token it issued itself for every
// package outside @vanillabp, so the script logs in as admin/admin (NPM_REGISTRY_USER, NPM_REGISTRY_PASSWORD).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const readManifest = async (file) => JSON.parse(await readFile(file, 'utf8'));
const dependencySections = ['dependencies', 'peerDependencies', 'optionalDependencies'];

const foldersOfPattern = async (folder, pattern) => {
  if (!pattern.endsWith('*')) return [pattern];
  const prefix = pattern.slice(0, -1);
  const parent = prefix.slice(0, prefix.lastIndexOf('/') + 1);
  const names = await readdir(join(folder, parent));
  return names.filter((name) => `${parent}${name}`.startsWith(prefix)).sort().map((name) => `${parent}${name}`);
};

// The public workspace packages, each package after the workspace packages it depends on.
export const publishOrder = async (folder) => {
  const rootManifest = await readManifest(join(folder, 'package.json'));
  const packages = [];
  for (const pattern of rootManifest.workspaces) {
    for (const path of await foldersOfPattern(folder, pattern)) {
      const manifest = await readManifest(join(folder, path, 'package.json'));
      if (!manifest.private) packages.push({ name: manifest.name, version: manifest.version, path, manifest });
    }
  }
  const names = new Set(packages.map((p) => p.name));
  const ordered = [];
  const visiting = new Set();
  const visit = (p) => {
    if (ordered.includes(p)) return;
    if (visiting.has(p.name)) throw new Error(`dependency cycle at ${p.name}`);
    visiting.add(p.name);
    for (const section of dependencySections) {
      for (const dependency of Object.keys(p.manifest[section] ?? {})) {
        if (names.has(dependency)) visit(packages.find((q) => q.name === dependency));
      }
    }
    ordered.push(p);
  };
  packages.forEach(visit);
  return ordered;
};

const registry = process.env.NPM_REGISTRY_URL ?? 'http://localhost:4873';

const missingFiles = (folder, p) =>
  (p.manifest.files ?? []).filter((file) => !existsSync(join(folder, p.path, file)));

const login = async () => {
  const user = process.env.NPM_REGISTRY_USER ?? 'admin';
  const response = await fetch(`${registry}/-/user/org.couchdb.user:${user}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: user, password: process.env.NPM_REGISTRY_PASSWORD ?? 'admin' }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.token) {
    console.error(`Login at ${registry} as ${user} failed (${response.status} ${body.error ?? ''}). Is the registry running?`);
    process.exit(1);
  }
  return body.token;
};

const run = (args, capture) => {
  const result = spawnSync('npm', args, { encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  return result;
};

const main = async () => {
  const folder = join(fileURLToPath(import.meta.url), '..', '..');
  const unpublish = process.argv.includes('--unpublish');
  const packages = await publishOrder(folder);
  if (!unpublish) {
    for (const p of packages) {
      const missing = missingFiles(folder, p);
      if (missing.length > 0) {
        console.error(`${p.name} is not built (${missing.join(', ')} missing in ${p.path}). Run: npm run build`);
        process.exit(1);
      }
    }
  }
  const tokenOption = `--${registry.replace(/^https?:/, '').replace(/\/$/, '')}/:_authToken=${await login()}`;
  for (const p of unpublish ? [...packages].reverse() : packages) {
    if (unpublish) {
      console.log(`unpublish ${p.name}@${p.version}`);
      const result = run(['unpublish', `${p.name}@${p.version}`, '--registry', registry, tokenOption, '--force']);
      if (result.status !== 0) process.exit(result.status ?? 1);
      continue;
    }
    console.log(`publish ${p.name}@${p.version} to ${registry}`);
    // npm 11 refuses a prerelease version without a tag; a final version gets the tag latest.
    const tag = p.version.includes('-') ? ['--tag', 'snapshot'] : [];
    const result = run(['publish', '--workspace', p.path, '--registry', registry, tokenOption, ...tag], true);
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    if (result.status !== 0) {
      console.error(`\nPublishing ${p.name}@${p.version} failed.`);
      if (/previously published|E403|E409|cannot publish over/i.test(result.stderr)) {
        console.error(
          'The registry keeps a published version for good. To publish again, bump the version with ' +
            '`npm run set-version <version>` (and the lock file follows), or remove ' +
            'it first with `npm run unpublish:npm`, or start with an empty registry (`docker compose down -v`).'
        );
      }
      process.exit(result.status ?? 1);
    }
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
