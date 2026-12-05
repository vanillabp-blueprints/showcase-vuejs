// PKG-025: the nginx image only serves the files of the user interface; an unknown path gets index.html.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const image = 'business-cockpit-ui-nginx-test';
const container = 'business-cockpit-ui-nginx-test';
let port;

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const ask = (path) => fetch(`http://127.0.0.1:${port}${path}`, { redirect: 'manual' });

before(async () => {
  // The image copies packages/ui/dist; a folder of its own stands in for a build.
  const context = mkdtempSync(join(tmpdir(), 'nginx-context-'));
  mkdirSync(join(context, 'packages/ui/dist/assets'), { recursive: true });
  writeFileSync(join(context, 'packages/ui/dist/index.html'), '<html>the shell</html>');
  writeFileSync(join(context, 'packages/ui/dist/assets/main-1234.js'), 'console.log(1)');
  cpSync('docker', join(context, 'docker'), { recursive: true });
  docker('build', '-q', '-t', image, '-f', join(context, 'docker/Dockerfile'), context);
  rmSync(context, { recursive: true });
  docker('rm', '-f', container);
  docker('run', '-d', '--name', container, '-p', '127.0.0.1::80', image);
  port = docker('port', container, '80/tcp').split(':').pop();
  for (let attempt = 0; attempt < 50; attempt++) {
    try { await ask('/'); return; } catch { await new Promise((resolve) => setTimeout(resolve, 200)); }
  }
});

after(() => {
  docker('rm', '-f', container);
  docker('rmi', '-f', image);
});

test('PKG-025 a file of the user interface is served as it is', async () => {
  const answer = await ask('/assets/main-1234.js');
  assert.equal(answer.status, 200);
  assert.equal(await answer.text(), 'console.log(1)');
});

test('PKG-025 an unknown path gets index.html, which is not cached', async () => {
  const answer = await ask('/tasks/4711');
  assert.equal(answer.status, 200);
  assert.equal(await answer.text(), '<html>the shell</html>');
  assert.equal((await ask('/index.html')).headers.get('cache-control'), 'no-cache');
});

test('PKG-025 an unknown file below /assets/ is not found', async () => {
  assert.equal((await ask('/assets/missing.js')).status, 404);
});

test('PKG-025 nothing is forwarded to the backend', () => {
  const configuration = readFileSync('docker/nginx/default.conf.template', 'utf8');
  assert.doesNotMatch(configuration, /proxy_pass|upstream|fastcgi_pass/);
});
