import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createSimulator } from '../src/simulator.ts';

const simulator = createSimulator();
let address;

before(async () => {
  address = 'http://127.0.0.1:' + (await simulator.listen(0));
});
after(() => simulator.close());

const call = (path, options) => fetch(address + path, options);
const registerModule = (id, accessibleToGroups) =>
  call('/bpms/api/v1_1/workflow-module/' + id, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ uri: '/wm/' + id, accessibleToGroups }),
  });
const idsOfVisibleModules = async () => (await (await call('/official-api/gui/api/v1/workflow-module')).json()).modules.map((module) => module.id).sort();

test('PKG-054 the simulator answers the GUI API under /gui/api/v1', async () => {
  const information = await (await call('/gui/api/v1/app/info')).json();
  assert.equal(information.titleShort, 'acme');
});

test('PKG-054 the simulator answers an unknown path with 404', async () => {
  assert.equal((await call('/gui/api/v1/nothing')).status, 404);
});

test('PKG-054 a module of the BPMS API shows in the official GUI API only for a user in its groups', async () => {
  await registerModule('open-module', []);
  await registerModule('closed-module', ['clerks']);
  assert.deepEqual(await idsOfVisibleModules(), ['open-module']);

  await call('/dev-shell/user/anna?groups=clerks', { method: 'PUT' });
  assert.deepEqual(await idsOfVisibleModules(), ['closed-module', 'open-module']);

  await call('/dev-shell/user/ben?groups=others', { method: 'PUT' });
  assert.deepEqual(await idsOfVisibleModules(), ['open-module']);
});

test('PKG-054 the update stream delivers an event when a test sends one', async () => {
  const response = await call('/gui/api/v1/updates');
  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  const reader = response.body.getReader();
  await reader.read();
  simulator.sendUpdate('task-created', { id: 'task-1' });
  const { value } = await reader.read();
  assert.match(new TextDecoder().decode(value), /event: task-created\ndata: {"id":"task-1"}/);
  await reader.cancel();
});
