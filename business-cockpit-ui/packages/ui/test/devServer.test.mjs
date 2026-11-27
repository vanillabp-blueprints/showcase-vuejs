import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hotReloadPortOf } from '../hotReloadPort.ts';
import viteConfig from '../vite.config.ts';

test('PKG-064 the root script dev starts the dev server of the user interface', () => {
  const root = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  assert.equal(root.scripts.dev, 'npm run dev --workspace packages/ui');
  const own = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(own.scripts.dev, 'vite');
});

test('PKG-064 the dev server listens on a fixed port of every interface (a dev container forward reaches it) and refuses another one', () => {
  assert.equal(viteConfig.server.host, '0.0.0.0');
  assert.equal(typeof viteConfig.server.port, 'number');
  assert.equal(viteConfig.server.strictPort, true);
});

test('PKG-064 the dev server serves the base path / and answers an unknown path with index.html', () => {
  assert.equal(viteConfig.base, '/');
  assert.equal(viteConfig.appType, 'spa');
});

test('PKG-064 the hot reload reaches the dev server directly, not through the backend', () => {
  assert.equal(viteConfig.server.hmr.clientPort, hotReloadPortOf(viteConfig.server.port, process.env));
});
