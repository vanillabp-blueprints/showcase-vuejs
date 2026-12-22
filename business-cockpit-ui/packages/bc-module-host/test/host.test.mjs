import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as types from '@acme/bc-types';
import * as kit from '@acme/bc-module-kit';
import { BcHostError, addressOf, areasOf, createModuleHost, createShellActions, parseAddress, whyNameIsRefused } from '../src/index.ts';

const sourceOfHost = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/index.ts'), 'utf8');

/** A browser as far as the host needs it: the registry of web components and createElement. */
function installBrowser(definedNames = []) {
  const registry = new Map(definedNames.map((name) => [name, class {}]));
  const waiting = new Map();
  globalThis.customElements = {
    get: (name) => registry.get(name),
    define: (name, element) => {
      registry.set(name, element);
      waiting.get(name)?.();
    },
    whenDefined: (name) => (registry.has(name) ? Promise.resolve() : new Promise((done) => waiting.set(name, done))),
  };
  globalThis.document = { createElement: (name) => ({ localName: name }) };
}

const manifest = { manifestVersion: 1, entries: { UserTaskForm: 'form.js', Parts: 'parts.js', Header: 'header.js', WorkflowPage: 'page.js' } };
const files = {
  'https://m.test/wm/taxi-ride/bc-manifest.json': JSON.stringify(manifest),
  'https://m.test/wm/taxi-ride/form.js': {
    userTaskForm: (userTask) => ({ entry: 'Parts', element: { all: 'taxi-ride-x-all', body: 'taxi-ride-x-body', other: 'taxi-ride-x-other' }, userTask }),
  },
  'https://m.test/wm/taxi-ride/header.js': { header: () => [] },
  'https://m.test/wm/taxi-ride/parts.js': {},
  'https://m.test/wm/taxi-ride/page.js': { notTheName: () => undefined },
};
const hostOfFiles = (options = {}) => {
  const host = createModuleHost({
    readText: async (url) => files[url] ?? Promise.reject(new Error('404')),
    importModule: async (url) => files[url],
    ...options,
  });
  host.register('TaxiRide', 'https://m.test/wm/taxi-ride');
  return host;
};

test('PKG-051 the kit and the host agree on the prefix of a module id', () => {
  assert.equal(kit.elementPrefix('TaxiRide'), 'taxi-ride');
  assert.equal(kit.elementPrefix('loan_approval.2'), 'loan-approval-2');
  assert.equal(kit.elementPrefix('4711'), 'wm-4711');
  assert.equal(typeof kit.createElementNames, 'function');
  assert.equal(createModuleHost.length <= 1, true);
});

test('PKG-051 the host refuses a web component whose name does not start with the prefix of the module', async () => {
  installBrowser(['other-module-x']);
  await assert.rejects(hostOfFiles().draw('TaxiRide', { entry: 'Parts', element: 'other-module-x' }), (error) => {
    assert.ok(error instanceof BcHostError);
    assert.equal(error.code, 'WRONG_ELEMENT_NAME');
    assert.match(error.message, /TaxiRide/);
    return true;
  });
});

test('PKG-050 the host asks the data entry and draws the areas of the interview', async () => {
  installBrowser(['taxi-ride-x-all', 'taxi-ride-x-body', 'taxi-ride-x-other']);
  const host = hostOfFiles();
  const parts = await host.ask('TaxiRide', 'UserTaskForm', { id: '1' });
  const drawn = await host.draw('TaxiRide', parts);
  assert.deepEqual(Object.keys(drawn), ['body'], 'the area the cockpit knows, not all and not the unknown area');
  assert.equal(drawn.body.localName, 'taxi-ride-x-body');
});

test('PKG-050 the host draws all when the module names no area of the cockpit, and nothing when it names neither', async () => {
  installBrowser(['taxi-ride-x-all', 'taxi-ride-x-other']);
  const host = hostOfFiles({ areas: ['body'] });
  const drawnAll = await host.draw('TaxiRide', { entry: 'Parts', element: { all: 'taxi-ride-x-all', other: 'taxi-ride-x-other' } });
  assert.deepEqual(Object.keys(drawnAll), ['all']);
  assert.equal(await host.draw('TaxiRide', { entry: 'Parts', element: { other: 'taxi-ride-x-other' } }), undefined);
});

test('PKG-050 an entry the manifest does not name asks nothing, and a missing web component is reported', async () => {
  installBrowser();
  const host = hostOfFiles({ definedWithin: 50 });
  assert.equal(await host.ask('TaxiRide', 'UserTaskList', {}), undefined);
  await assert.rejects(host.draw('TaxiRide', { entry: 'Parts', element: 'taxi-ride-x-all' }), { code: 'ELEMENT_NOT_DEFINED' });
});

test('PKG-057 the host calls the function EXPORT_NAMES names, and it writes no export name itself', async () => {
  const host = hostOfFiles();
  assert.deepEqual(await host.ask('TaxiRide', 'Header'), [], `calls ${kit.EXPORT_NAMES.Header}`);
  const reported = [];
  const original = console.error;
  console.error = (message) => reported.push(message);
  try {
    assert.equal(await host.ask('TaxiRide', 'WorkflowPage', {}), undefined);
  } finally {
    console.error = original;
  }
  assert.match(reported[0], new RegExp(`${kit.EXPORT_NAMES.WorkflowPage}.*TaxiRide|TaxiRide.*${kit.EXPORT_NAMES.WorkflowPage}`));
  for (const exportName of Object.values(kit.EXPORT_NAMES)) {
    assert.equal(sourceOfHost.includes(`'${exportName}'`), false, `the host source names ${exportName}`);
    assert.equal(sourceOfHost.includes(`"${exportName}"`), false, `the host source names ${exportName}`);
  }
  assert.equal(types.EXPORT_NAMES, kit.EXPORT_NAMES, 'one EXPORT_NAMES for the types library and the kit');
});

const twoModules = () => {
  const reads = [];
  const known = {
    'https://m.test/wm/taxi-ride/bc-manifest.json': JSON.stringify({ manifestVersion: 1, entries: { Header: 'header.js' } }),
    'https://m.test/wm/taxi-ride/header.js': { header: () => [{ entry: 'Parts', element: 'taxi-ride-x' }] },
    'https://m.test/wm/loans/bc-manifest.json': JSON.stringify({ manifestVersion: 1, entries: { UserTaskForm: 'form.js' } }),
    'https://m.test/wm/loans/form.js': { userTaskForm: () => undefined },
  };
  const host = createModuleHost({
    readText: async (url) => { reads.push(url); return known[url]; },
    importModule: async (url) => known[url],
  });
  host.register('TaxiRide', 'https://m.test/wm/taxi-ride');
  host.register('loans', 'https://m.test/wm/loans');
  return { host, reads };
};

test('EXT-010 an extension point outside the lists asks every module, one for a row asks only the module of the row', async () => {
  const outside = twoModules();
  const answers = await outside.host.askAll('Header', { id: 'clara' });
  assert.deepEqual(answers, [{ workflowModuleId: 'TaxiRide', answer: [{ entry: 'Parts', element: 'taxi-ride-x' }] }]);
  assert.equal(outside.reads.length, 2);

  const ofRow = twoModules();
  await ofRow.host.ask('loans', 'UserTaskForm', { id: 't1' });
  assert.deepEqual(ofRow.reads, ['https://m.test/wm/loans/bc-manifest.json']);
});

test('EXT-011 a module whose manifest names no such entry causes no error and no message', async () => {
  const messages = [];
  const original = console.error;
  console.error = (message) => messages.push(message);
  try {
    const { host } = twoModules();
    assert.equal(await host.ask('loans', 'Header'), undefined);
    assert.deepEqual(await host.askAll('WorkflowPage'), []);
  } finally {
    console.error = original;
  }
  assert.deepEqual(messages, []);
});

const quiet = async (work) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = original;
  }
};

test('EXT-044 a name starting with the longer prefix of another module is refused, the module itself may use it', async () => {
  installBrowser(['taxi-ride-confirm', 'taxi-confirm']);
  const host = hostOfFiles();
  host.register('taxi', 'https://m.test/wm/taxi');
  host.register('taxi-ride', 'https://m.test/wm/taxi-ride');
  await quiet(() => assert.rejects(host.draw('taxi', { entry: 'Parts', element: 'taxi-ride-confirm' }), { code: 'WRONG_ELEMENT_NAME', prefix: 'taxi-' }));
  assert.ok(host.canDrawAtOnce('taxi', { entry: 'Parts', element: 'taxi-confirm' }));
  assert.ok(host.canDrawAtOnce('taxi-ride', { entry: 'Parts', element: 'taxi-ride-confirm' }));
  for (const name of ['taxi-Ride-x', 'font-face', 'taxi', '1taxi-x']) {
    await quiet(() => assert.rejects(host.draw('taxi', { entry: 'Parts', element: name }), { code: 'WRONG_ELEMENT_NAME' }), name);
  }
});

test('EXT-044 a name is checked in linear time, also a long row of hyphens which is no valid name', () => {
  // Before, one expression read the hyphens around the required one in many ways: 100000 hyphens
  // after "a-" and a character which is not allowed took minutes.
  const hostile = `a-${'-'.repeat(100_000)}!`;
  const started = performance.now();
  assert.match(whyNameIsRefused(hostile, 'a-', []), /no valid name of a custom element/);
  assert.ok(performance.now() - started < 1000, `took ${Math.round(performance.now() - started)} ms`);
  assert.equal(whyNameIsRefused('taxi-ride.x_1-', 'taxi-', []), undefined);
  assert.match(whyNameIsRefused('taxi', 'taxi-', []), /no valid name/);
  assert.match(whyNameIsRefused('-taxi-x', 'taxi-', []), /no valid name/);
});

test('EXT-041 an entry the manifest does not name draws nothing and is no error, and a cockpit without areas draws all', async () => {
  installBrowser(['taxi-ride-x-all']);
  const host = hostOfFiles({ definedWithin: 50, areas: [] });
  assert.equal(await host.draw('TaxiRide', { entry: 'NoSuchEntry', element: 'taxi-ride-never' }), undefined);
  assert.deepEqual(Object.keys(await host.draw('TaxiRide', { entry: 'Parts', element: { all: 'taxi-ride-x-all', body: 'taxi-ride-x-body' } })), ['all']);
});

test('EXT-045 ten parts asked at the same time read the manifest once and import each entry once', async () => {
  installBrowser(['taxi-ride-x-body']);
  const imports = [];
  const reads = [];
  const host = hostOfFiles({
    readText: async (url) => (reads.push(url), files[url]),
    importModule: async (url) => (imports.push(url), files[url]),
  });
  await Promise.all(Array.from({ length: 10 }, async () => host.draw('TaxiRide', await host.ask('TaxiRide', 'UserTaskForm', {}))));
  assert.equal(reads.length, 1);
  assert.deepEqual(imports, ['https://m.test/wm/taxi-ride/form.js']);
});

test('EXT-046 a part whose web components are defined already needs no import and no waiting', () => {
  installBrowser(['taxi-ride-x-body']);
  const imports = [];
  const host = hostOfFiles({ importModule: async (url) => (imports.push(url), files[url]) });
  const parts = { entry: 'Parts', element: 'taxi-ride-x-body' };
  assert.equal(host.canDrawAtOnce('TaxiRide', parts), true);
  assert.equal(host.drawAtOnce('TaxiRide', parts).all.localName, 'taxi-ride-x-body');
  assert.deepEqual(imports, []);
  assert.equal(host.canDrawAtOnce('TaxiRide', { entry: 'Parts', element: 'taxi-ride-x-other' }), false);
});

test('EXT-047 the manifest is read again after the recheck time and not before, and a failed read keeps the old one', async () => {
  const reads = [];
  let failing = false;
  const host = hostOfFiles({
    manifestRecheckMs: 40,
    readText: async (url) => {
      reads.push(url);
      if (failing) throw new Error('down');
      return files[url];
    },
  });
  const later = (ms) => new Promise((done) => setTimeout(done, ms));
  await host.ask('TaxiRide', 'Header');
  await host.ask('TaxiRide', 'Header');
  assert.equal(reads.length, 1);
  await later(60);
  await host.ask('TaxiRide', 'Header');
  assert.equal(reads.length, 2);
  await host.ask('TaxiRide', 'Header');
  assert.equal(reads.length, 2);
  await later(60);
  failing = true;
  assert.deepEqual(await host.ask('TaxiRide', 'Header'), []);
  assert.equal(reads.length, 3);
  assert.equal(kit.MANIFEST_FILE_NAME, 'bc-manifest.json');
});

test('EXT-048 and EXT-049 a new build drops the loaded entries and tells its users; a name of the earlier build is refused', async () => {
  installBrowser();
  const second = { manifestVersion: 1, buildVersion: '2', entries: { Header: 'header2.js', Parts: 'parts2.js' } };
  const current = { text: JSON.stringify({ ...manifest, buildVersion: '1' }) };
  const imports = [];
  const told = [];
  const host = createModuleHost({
    manifestRecheckMs: 10,
    readText: async () => current.text,
    importModule: async (address) => {
      imports.push(address);
      if (address.endsWith('parts.js')) globalThis.customElements.define('taxi-ride-x-one', class {});
      return address.endsWith('header.js') ? { header: () => [] } : {};
    },
    onNewBuild: (id) => told.push(id),
  });
  host.register('TaxiRide', 'https://m.test/wm/taxi-ride');
  await host.draw('TaxiRide', { entry: 'Parts', element: 'taxi-ride-x-one' });
  await host.ask('TaxiRide', 'Header');
  current.text = JSON.stringify(second);
  await new Promise((done) => setTimeout(done, 30));
  await host.ask('TaxiRide', 'Header');
  await new Promise((done) => setTimeout(done));

  assert.deepEqual(told, ['TaxiRide']);
  assert.ok(imports.includes('https://m.test/wm/taxi-ride/header2.js'));
  assert.throws(() => host.canDrawAtOnce('TaxiRide', { entry: 'Parts', element: 'taxi-ride-x-one' }), (error) => error.code === 'ALREADY_DEFINED');
});

test('EXT-051 a module without a manifest has no parts and its manifest is read once', async () => {
  installBrowser();
  const reads = [];
  const host = hostOfFiles({ manifestRecheckMs: 1, readText: async (url) => void reads.push(url) });
  assert.equal(await host.ask('TaxiRide', 'Header'), undefined);
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(await host.ask('TaxiRide', 'Header'), undefined);
  assert.equal(await host.draw('TaxiRide', { entry: 'Parts', element: 'taxi-ride-x-one' }), undefined);
  assert.equal(reads.length, 1);
});

test('EXT-053 a module with the prefix of another module causes a warning', () => {
  const warnings = [];
  const real = console.warn;
  console.warn = (text) => warnings.push(text);
  try {
    const host = hostOfFiles();
    host.register('taxi-ride', 'https://m.test/wm/other');
    host.register('loan', 'https://m.test/wm/loan');
  } finally {
    console.warn = real;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /TaxiRide.*taxi-ride|taxi-ride.*TaxiRide/);
});

// --- the page bus and the properties of a part --------------------------------------------------

/** An element as far as the answers need it: it records the events dispatched on it. */
function installEvents() {
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  const element = () => {
    const listeners = {};
    const seen = [];
    return {
      seen,
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
      removeEventListener: (type, listener) => (listeners[type] = (listeners[type] ?? []).filter((one) => one !== listener)),
      dispatchEvent: (event) => { seen.push(event); (listeners[event.type] ?? []).forEach((listener) => listener(event)); return true; },
    };
  };
  return element;
}

/** What the wrapper of the kit does: one request, the one answer. */
const asked = (element, action, args = {}) => new Promise((resolve) => {
  element.addEventListener('bc-response', (event) => resolve(event.detail));
  element.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action, args } }));
});

test('EXT-054 a sendTo to an area without a web component on the page is answered with NO_TARGET', async () => {
  const newElement = installEvents();
  const { createPageBus, answerRequests } = await import('../src/index.ts');
  const bus = createPageBus();
  const sender = newElement();
  bus.join('body', sender);
  answerRequests(sender, bus.actions);

  const answer = await asked(sender, 'page.sendTo', { target: 'information', message: 'hello' });

  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'NO_TARGET');
});

test('EXT-054 a request that does not get through is answered with FAILED', async () => {
  const newElement = installEvents();
  const { answerRequests } = await import('../src/index.ts');
  const element = newElement();
  answerRequests(element, { 'userTask.claim': () => { throw new TypeError('Failed to fetch'); } });

  const answer = await asked(element, 'userTask.claim', { userTaskId: 't1' });

  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'FAILED');
  assert.match(answer.error.message, /Failed to fetch/);
});

test('DS-008 an action without a handler goes to the fallback of the host, which names it in its refusal', async () => {
  const newElement = installEvents();
  const { answerRequests } = await import('../src/index.ts');
  const element = newElement();
  answerRequests(element, {}, (action) => { throw { code: 'UNKNOWN_ACTION', message: `Not here: ${action}` }; });

  const answer = await asked(element, 'cockpit.somethingElse', {});

  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'UNKNOWN_ACTION');
  assert.equal(answer.error.message, 'Not here: cockpit.somethingElse');
});

test('EXT-055 the page bus answers page.sendTo, page.subscribe and page.unsubscribe, and keeps a message until the area subscribes', async () => {
  const newElement = installEvents();
  const { createPageBus, answerRequests } = await import('../src/index.ts');
  const bus = createPageBus();
  const [body, information] = [newElement(), newElement()];
  bus.join('body', body);
  bus.join('information', information);
  answerRequests(body, bus.actions);
  answerRequests(information, bus.actions);

  assert.deepEqual((await asked(body, 'page.sendTo', { target: 'information', message: 'early' })).ok, true);
  const subscribed = await asked(information, 'page.subscribe');
  assert.equal(subscribed.ok, true);
  await new Promise((done) => setTimeout(done, 5));
  const messages = information.seen.filter((event) => event.type === 'bc-message');
  assert.deepEqual(messages.map((event) => event.detail), [{ subscriptionId: subscribed.result.subscriptionId, from: 'body', message: 'early' }]);

  await asked(body, 'page.sendTo', { target: 'information', message: 'late' });
  assert.equal(information.seen.filter((event) => event.type === 'bc-message').length, 2);

  assert.equal((await asked(information, 'page.unsubscribe', { subscriptionId: subscribed.result.subscriptionId })).ok, true);
  await asked(body, 'page.sendTo', { target: 'information', message: 'after' });
  assert.equal(information.seen.filter((event) => event.type === 'bc-message').length, 2);
});

test('EXT-056 every kind of part gets exactly its properties', async () => {
  const { propertiesOfPart } = await import('../src/index.ts');
  const context = {
    userTask: { id: 't1' }, workflow: { id: 'w1' }, workflowModule: { id: 'taxi-ride' },
    language: 'de', currentUser: { id: 'clerk' }, data: { a: 1 }, area: 'body',
  };

  assert.deepEqual(propertiesOfPart('userTaskArea', context), { userTask: context.userTask, area: 'body', language: 'de', currentUser: context.currentUser });
  assert.deepEqual(propertiesOfPart('workflowArea', context), { workflow: context.workflow, area: 'body', language: 'de', currentUser: context.currentUser });
  assert.deepEqual(propertiesOfPart('dialog', context), { workflowModule: context.workflowModule, language: 'de', currentUser: context.currentUser, data: context.data });
  assert.deepEqual(propertiesOfPart('other', context), { workflowModule: context.workflowModule, language: 'de', currentUser: context.currentUser });
  assert.equal(propertiesOfPart('userTaskArea', { ...context, area: undefined }).area, 'all');
});

test('DS-005 the dev shells share the areas of the page and the address rules of the cockpit', () => {
  assert.deepEqual(areasOf({ entry: 'E', element: 'a-b' }), { all: 'a-b' });
  assert.deepEqual(areasOf({ entry: 'E', element: { all: 'x-a', body: 'x-b', other: 'x-c' } }), { body: 'x-b' });
  assert.deepEqual(areasOf({ entry: 'E', element: { all: 'x-a' } }), { all: 'x-a' });
  assert.deepEqual(parseAddress('/tasks/a%20b'), { kind: 'tasks', id: 'a b' });
  assert.deepEqual(parseAddress('/nothing'), { kind: 'start' });
  assert.equal(addressOf('workflows', 'a b'), '/workflows/a%20b');
});

test('DS-006 the neutral actions of a dev shell tell a toast for showNotification and refuse an unknown action by name', async () => {
  const toasts = [];
  const { byName, whenUnknown } = createShellActions({
    workflowModuleId: 'm', components: {}, language: () => 'en', currentUser: () => undefined, pageActions: {}, goTo: () => {},
    overlays: { showToast: (toast) => toasts.push(toast), dialog: () => undefined, setDialog: () => {} },
    createPart: () => undefined, loadUserTask: async () => ({}), loadUserTasksOfWorkflow: async () => [],
  });
  byName['cockpit.showNotification']({ level: 'success', text: 'Saved' });
  assert.deepEqual(toasts, [{ level: 'success', text: 'Saved' }]);
  assert.throws(() => whenUnknown('cockpit.somethingElse', {}), { message: 'The dev shell does not do the action "cockpit.somethingElse".' });
  assert.equal(toasts[1].level, 'warning');
});
