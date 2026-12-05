import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { AREA_ALL, createElementNames, EXPORT_NAMES } from '@acme/bc-module-kit';
import { createModuleHost, PAGE_AREAS } from '../../../packages/bc-module-host/src/index.ts';

const modulesFolder = join(dirname(fileURLToPath(import.meta.url)), '..');
const checkScript = join(modulesFolder, '../../packages/bc-module-kit/bin/bc-check-entries.js');

const modules = {
  'react-module': { framework: 'react', userTask: { bpmnProcessId: 'TaxiRide', taskDefinition: 'assessRisk' }, workflow: { bpmnProcessId: 'TaxiRide' } },
  'vue-module': { framework: 'vue', userTask: { bpmnProcessId: 'LoanApproval', taskDefinition: 'approveLoan' }, workflow: { bpmnProcessId: 'LoanApproval' } },
  'angular-module': { framework: '@angular/core', userTask: { bpmnProcessId: 'Onboarding', taskDefinition: 'welcome' }, workflow: { bpmnProcessId: 'Onboarding' } },
};
const distOf = (id) => join(modulesFolder, id, 'dist');
const packageOf = (id) => JSON.parse(readFileSync(join(modulesFolder, id, 'package.json'), 'utf8'));

/** A browser as far as the module host and defineBcElement need it. */
function installBrowser() {
  const registry = new Map();
  globalThis.HTMLElement = class {};
  const waiting = new Map();
  globalThis.customElements = {
    get: (name) => registry.get(name),
    define: (name, element) => {
      registry.set(name, element);
      waiting.get(name)?.();
    },
    whenDefined: (name) => (registry.has(name) ? Promise.resolve() : new Promise((done) => waiting.set(name, done))),
  };
  globalThis.document = {
    // Frameworks create plain elements, like template, while they load; only a web component has a class.
    createElement: (name) => Object.assign(registry.has(name) ? new (registry.get(name))() : {}, { localName: name }),
  };
}

function hostOfBuiltModules() {
  installBrowser();
  const host = createModuleHost({
    readText: async (url) => readFileSync(new URL(url), 'utf8'),
    importModule: (url) => import(url),
  });
  for (const id of Object.keys(modules)) host.register(id, pathToFileURL(distOf(id)).href);
  return host;
}

test('PKG-056 the three test modules are one React, one Vue and one Angular module', () => {
  assert.deepEqual(Object.keys(modules), ['react-module', 'vue-module', 'angular-module']);
  for (const [id, { framework }] of Object.entries(modules)) {
    const { dependencies } = packageOf(id);
    assert.ok(dependencies[framework], `${id} depends on ${framework}`);
    assert.match(dependencies[framework], /^\d+\.\d+\.\d+$/, 'an exact version');
    assert.ok(dependencies['@acme/bc-module-kit'], `${id} is built against the module kit of the repository`);
  }
  assert.match(packageOf('react-module').dependencies.react, /^19\./);
  assert.match(packageOf('vue-module').dependencies.vue, /^3\.5\./);
  assert.match(packageOf('angular-module').dependencies['@angular/core'], /^2[2-9]\./, 'the newest release, no older than Angular 22');
});

test('PKG-056 bc-check-entries passes on the built entries of every test module', () => {
  for (const id of Object.keys(modules)) {
    const result = spawnSync(process.execPath, [checkScript, join(distOf(id), 'bc-manifest.json'), '--metafile', join(modulesFolder, id, 'meta.json')], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${id}: ${result.stderr}`);
    assert.match(result.stdout, /every entry is fine/);
  }
});

test('PKG-065 the Angular test module is built by the Angular CLI, ahead of time', () => {
  const pkg = packageOf('angular-module');
  assert.ok(pkg.devDependencies['@angular/cli'] && pkg.devDependencies['@angular/build']);
  const config = JSON.parse(readFileSync(join(modulesFolder, 'angular-module/angular.json'), 'utf8'));
  assert.equal(config.projects['angular-module'].architect.build.builder, '@angular/build:application');
  const build = readFileSync(join(modulesFolder, 'angular-module/build.mjs'), 'utf8');
  assert.match(build, /'build'\]/, 'runs ng build');
  assert.equal(/esbuild/.test(build), false, 'no esbuild build of its own');
  const everyFile = readdirSync(distOf('angular-module')).filter((name) => name.endsWith('.js')).map((name) => readFileSync(join(distOf('angular-module'), name), 'utf8'));
  assert.equal(everyFile.some((text) => text.includes('ɵcmp') && text.includes('ɵfac')), true, 'the components are compiled: they carry ɵcmp and ɵfac');
  assert.equal(everyFile.some((text) => /ɵɵngDeclareComponent|JitCompiler|ɵcompileComponent/.test(text)), false, 'no linker or JIT code');
});

test('PKG-056 the modules bring different columns', async () => {
  const host = hostOfBuiltModules();
  const columns = {};
  for (const [id, { userTask }] of Object.entries(modules)) {
    columns[id] = (await host.ask(id, 'UserTaskList', userTask)).map((column) => column.path).join();
  }
  assert.equal(new Set(Object.values(columns)).size, 3, JSON.stringify(columns));
  assert.equal(await host.ask('react-module', 'UserTaskList', modules['vue-module'].userTask), undefined, 'not the module’s user task');
});

test('PKG-050 the host asks and draws the parts of every module, the areas of the interview or all', async () => {
  const host = hostOfBuiltModules();
  const drawnAreas = {};
  for (const [id, { userTask, workflow }] of Object.entries(modules)) {
    const form = await host.ask(id, 'UserTaskForm', userTask);
    const page = await host.ask(id, 'WorkflowPage', workflow);
    drawnAreas[id] = {
      form: Object.keys(await host.draw(id, form)),
      page: Object.keys(await host.draw(id, page)),
    };
  }
  assert.deepEqual(drawnAreas['react-module'], { form: PAGE_AREAS, page: [AREA_ALL] });
  assert.deepEqual(drawnAreas['vue-module'], { form: [AREA_ALL], page: PAGE_AREAS });
  assert.deepEqual(drawnAreas['angular-module'], { form: PAGE_AREAS, page: [AREA_ALL] });
});

test('PKG-056 together the modules cover every extension point of the interview', async () => {
  const host = hostOfBuiltModules();
  const header = await host.ask('react-module', 'Header', { id: 'clerk' });
  assert.equal(header.length, 1);
  assert.equal((await host.draw('react-module', header[0])).all.localName.startsWith('react-module-'), true);
  assert.equal(await host.ask('vue-module', 'Header', { id: 'clerk' }), undefined, 'a module without Header is no error');
  for (const entry of Object.keys(EXPORT_NAMES)) {
    const manifests = Object.keys(modules).map((id) => JSON.parse(readFileSync(join(distOf(id), 'bc-manifest.json'), 'utf8')).entries);
    assert.ok(manifests.some((entries) => entry in entries), `a test module names ${entry}`);
  }
});

test('PKG-053 the web components of the test modules carry the module id, the build and the BPMN ids', async () => {
  const host = hostOfBuiltModules();
  const form = await host.ask('react-module', 'UserTaskForm', modules['react-module'].userTask);
  assert.match(form.element.body, /^react-module-[a-z0-9]+-taxi-ride--assess-risk--form$/);
  const names = createElementNames('TaxiRide', 'b1');
  assert.equal(names.userTask('TaxiRide', 'assessRisk', 'form'), 'taxi-ride-b1-taxi-ride--assess-risk--form');
  assert.equal(names.workflow('TaxiRide', 'page'), 'taxi-ride-b1-taxi-ride--page');
  assert.equal(names.custom('start'), 'taxi-ride-b1-start');
  assert.throws(() => names.custom('a--b'));
  assert.throws(() => names.workflow('TaxiRide', 'a--b'));
  assert.throws(() => names.workflow('!!', 'page'));
});
