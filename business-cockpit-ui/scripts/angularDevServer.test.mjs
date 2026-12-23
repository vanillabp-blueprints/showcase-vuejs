import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const text = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(text(path));
const filesBelow = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });
const skip = new Set(['node_modules', 'dist', 'dist-test-app', 'dist-app-angular', '.angular', 'test-results', 'plan']);
const filesOfRepository = (folder) =>
  readdirSync(folder).flatMap((name) => {
    if (skip.has(name) || name.startsWith('.')) return [];
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesOfRepository(path) : [path];
  });

test('DS-029 the Angular dev shell and the compare app are served by ng serve, no Vite plugin compiles Angular', () => {
  for (const path of ['packages/bc-dev-shell-angular/package.json', 'e2e/compare/package.json', 'package.json']) {
    assert.doesNotMatch(text(path), /analogjs/, path);
  }
  const shell = json('packages/bc-dev-shell-angular/package.json');
  assert.ok(shell.devDependencies['@angular/cli'], 'the Angular CLI is a dev dependency of the dev shell');
  assert.match(shell.devDependencies['@angular/cli'], /^22\./, 'the dev shell is built with Angular 22');
  for (const [file, project, port] of [['packages/bc-dev-shell-angular/angular.json', 'test-app', 5177], ['e2e/compare/angular.json', 'app-angular', 5179]]) {
    const config = json(file);
    const serve = config.projects[project].architect.serve;
    assert.equal(serve.builder, '@angular/build:dev-server', file);
    assert.equal(serve.options.port, port, file);
    assert.equal(serve.options.host, '127.0.0.1', file);
    assert.equal(config.projects[project].architect.build.builder, '@angular/build:application', file);
  }
  const playwright = text('playwright.config.ts');
  assert.match(playwright, /command: 'npx ng serve', cwd: 'packages\/bc-dev-shell-angular'/);
  assert.match(playwright, /command: 'npx ng serve', cwd: 'e2e\/compare'/);
  assert.doesNotMatch(playwright, /npx vite packages\/bc-dev-shell-angular|npx vite e2e\/compare\/app-angular/);
  for (const file of ['packages/bc-dev-shell-angular/test-app/vite.config.ts', 'e2e/compare/app-angular/vite.config.ts']) {
    assert.equal(existsSync(join(root, file)), false, `${file} is gone`);
  }
});

test('DS-029 no file of the repository names the Analog plugin any more, apart from the plan', () => {
  const found = filesOfRepository(root).filter((file) => /\.(ts|mjs|json|md|sh|yaml|yml)$/.test(file) && !file.endsWith('package-lock.json') && !file.includes('angularDevServer.test.mjs') && /analogjs/i.test(readFileSync(file, 'utf8')));
  assert.deepEqual(found, []);
});

test('PKG-056 the Angular test module has its own workspace beside the cockpit, and both are on Angular 22', () => {
  const rootWorkspaces = json('package.json').workspaces;
  assert.ok(!rootWorkspaces.some((entry) => /modules|angular-module/.test(entry)), 'the test modules are no workspaces of the root');
  const module = json('e2e/modules/angular-module/package.json');
  assert.match(module.dependencies['@angular/core'], /^22\./);
  assert.ok(existsSync(join(root, 'e2e/modules/angular-module/package-lock.json')), 'its own lock file');
  for (const path of ['packages/ui/package.json', 'packages/bc-dev-shell-angular/package.json', 'packages/bc-module-host/package.json']) {
    const pkg = json(path);
    const angular = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }['@angular/core'];
    if (angular) assert.match(angular, /^\^?22\./, path);
  }
  assert.match(json('node_modules/@angular/core/package.json').version, /^22\./);
});

test('DS-030 a published dev shell holds built JavaScript and no .vue file', () => {
  for (const framework of ['vue', 'react', 'angular']) {
    const folder = `packages/bc-dev-shell-${framework}`;
    assert.deepEqual(json(`${folder}/package.json`).files, ['dist'], framework);
    const output = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: join(root, folder), encoding: 'utf8' }));
    const paths = output[0].files.map((file) => file.path);
    assert.ok(paths.some((path) => path === 'dist/index.js'), `${framework} ships dist/index.js`);
    assert.deepEqual(paths.filter((path) => /\.vue$/.test(path)), [], framework);
  }
});

test('DS-031 the dev shells of React and Angular draw toasts as plain elements and the dialog as a native modal dialog, styled with theme tokens', () => {
  for (const framework of ['react', 'angular']) {
    const folder = join(root, `packages/bc-dev-shell-${framework}/src`);
    const sources = filesBelow(folder).filter((file) => !file.includes('generated') && /\.(ts|tsx)$/.test(file));
    const all = sources.map((file) => readFileSync(file, 'utf8')).join('\n');
    assert.match(all, /<dialog\b|createElement\('dialog'\)|createElement\("dialog"\)/, `${framework} uses the native dialog`);
    assert.match(all, /showModal\(\)/, `${framework} opens it modal`);
    const style = readFileSync(join(folder, 'shellStyle.ts'), 'utf8');
    const dialogRule = style.split('\n').filter((line) => /dev-shell-dialog/.test(line)).join('\n');
    assert.match(dialogRule, /var\(--/, `${framework} styles with tokens`);
    assert.doesNotMatch(dialogRule, /#[0-9a-fA-F]{3,8}\b|rgb\(/, `${framework} has no fixed colour in the dialog rule`);
  }
});

test('the closed questions are removed from plan/QUESTIONS.md', () => {
  assert.doesNotMatch(text('plan/QUESTIONS.md'), /^### Q-/m);
});

test('HANDOVER.md names ng serve for the Angular dev shell', () => {
  assert.match(text('HANDOVER.md'), /ng serve/);
});
