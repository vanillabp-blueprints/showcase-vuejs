import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const filesBelow = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });

// The frameworks of the workflow modules (the interview) and what a dev shell of each needs from it.
const frameworks = {
  vue: ['vue'],
  react: ['react', 'react-dom'],
  angular: ['@angular/core'],
};

test('DS-001 there is one dev shell package for every framework of the modules', () => {
  const shells = readdirSync(join(root, 'packages')).filter((name) => name.startsWith('bc-dev-shell-')).sort();
  assert.deepEqual(shells, Object.keys(frameworks).map((framework) => `bc-dev-shell-${framework}`).sort());
  for (const framework of Object.keys(frameworks)) {
    assert.equal(json(`packages/bc-dev-shell-${framework}/package.json`).name, `@acme/bc-dev-shell-${framework}`);
  }
});

test('PKG-034 a dev shell has its framework as a peer dependency, the module kit and the theme as dependencies', () => {
  for (const [framework, packages] of Object.entries(frameworks)) {
    const pkg = json(`packages/bc-dev-shell-${framework}/package.json`);
    for (const name of packages) {
      assert.ok(pkg.peerDependencies?.[name], `${framework} names ${name} as peer dependency`);
      assert.equal(pkg.dependencies?.[name], undefined, `${framework} does not bring its own ${name}`);
    }
    assert.ok(pkg.dependencies['@acme/bc-module-kit'], framework);
    assert.ok(pkg.dependencies['@acme/bc-theme'], framework);
  }
});

test('DS-028 the client of a dev shell is generated from the files of the official GUI API and of the dev shell simulator', () => {
  const config = readFileSync(join(root, 'scripts/openapi-ts-dev-shell-client.config.mjs'), 'utf8');
  assert.match(config, /clientOf\('official-gui-api'\)/);
  assert.match(config, /clientOf\('dev-shell-simulator-api'\)/);
  assert.doesNotMatch(config, /cockpit-gui-api/);
  const cockpit = json('cockpit.json');
  assert.equal(cockpit.devShellSimulatorApi.fileInJar, 'dev-shell-simulator-api.yaml');
  for (const framework of Object.keys(frameworks)) {
    assert.match(json(`packages/bc-dev-shell-${framework}/package.json`).scripts.generate, /openapi-ts-dev-shell-client\.config\.mjs/);
  }
});

test('DS-028 no call to the simulator is written by hand', () => {
  for (const framework of Object.keys(frameworks)) {
    const source = join(root, `packages/bc-dev-shell-${framework}/src`);
    const own = filesBelow(source).filter((file) => !file.includes(`${join(source, 'generated')}`) && /\.(ts|tsx|js|vue)$/.test(file));
    for (const file of own) {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /\bfetch\(|XMLHttpRequest|axios/, file);
    }
  }
});

test('DS-011 nobody is signed in when the simulator answers 401 or 200 without a body, any other refusal stays an error', async (context) => {
  const answers = context.mock.method(globalThis, 'fetch');
  const vite = await createServer({ root, configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, ws: false, watch: null } });
  try {
    for (const framework of Object.keys(frameworks)) {
      const { connectToSimulator, loadCurrentUser } = await vite.ssrLoadModule(join(root, `packages/bc-dev-shell-${framework}/src/devShellClients.ts`));
      connectToSimulator('http://simulator');
      answers.mock.mockImplementation(async () => new Response(null, { status: 401 }));
      assert.equal(await loadCurrentUser(), undefined, framework);
      answers.mock.mockImplementation(async () => new Response(null, { status: 200 }));
      assert.equal(await loadCurrentUser(), undefined, framework);
      answers.mock.mockImplementation(async () => Response.json({ id: 'jane' }));
      assert.deepEqual(await loadCurrentUser(), { id: 'jane' }, framework);
      for (const status of [403, 500]) {
        answers.mock.mockImplementation(async () => new Response('refused', { status }));
        await assert.rejects(loadCurrentUser(), { message: 'refused', status }, framework);
      }
      answers.mock.mockImplementation(async () => { throw new TypeError('no connection'); });
      await assert.rejects(loadCurrentUser(), { message: 'no connection' }, framework);
    }
  } finally {
    await vite.close();
  }
});
