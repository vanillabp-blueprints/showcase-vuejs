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

const guiApi = '/official-api/gui/api/v1';
const post = (path, body) =>
  call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((answer) => answer.json());

test('DS-003 the official GUI API lists the user tasks and the cases a test reported, newest first, in blocks', async () => {
  const task = (id, createdAt) => ({ id, createdAt, updatedAt: createdAt, workflowModuleId: 'm', bpmnProcessId: 'p', taskDefinition: 'd', title: { en: id }, workflowModuleUri: '/wm/m', uiUri: '/x', uiUriType: 'WEBCOMPONENT' });
  simulator.reportUserTask(task('old', '2026-01-01T00:00:00Z'));
  simulator.reportUserTask(task('new', '2026-02-01T00:00:00Z'));
  simulator.reportUserTask(task('middle', '2026-01-15T00:00:00Z'));

  const first = await post(guiApi + '/usertask', { pageNumber: 0, pageSize: 2 });
  assert.deepEqual(first.userTasks.map((entry) => entry.id), ['new', 'middle']);
  assert.equal(first.page.totalElements, 3);
  assert.equal(first.page.totalPages, 2);
  const second = await post(guiApi + '/usertask', { pageNumber: 1, pageSize: 2 });
  assert.deepEqual(second.userTasks.map((entry) => entry.id), ['old']);

  assert.equal((await (await call(guiApi + '/usertask/middle')).json()).title.en, 'middle');
  assert.equal((await call(guiApi + '/usertask/unknown')).status, 404);
});

test('DS-003 the official GUI API answers one case and the user tasks of a case', async () => {
  const when = '2026-03-01T00:00:00Z';
  const base = { createdAt: when, updatedAt: when, workflowModuleId: 'm', bpmnProcessId: 'p', title: { en: 'case' }, workflowModuleUri: '/wm/m', uiUri: '/x', uiUriType: 'WEBCOMPONENT' };
  simulator.reportWorkflow({ id: 'case-1', ...base });
  simulator.reportUserTask({ id: 'task-of-case', workflowId: 'case-1', taskDefinition: 'd', ...base });

  assert.equal((await post(guiApi + '/workflow', { pageNumber: 0, pageSize: 20 })).workflows[0].id, 'case-1');
  assert.equal((await (await call(guiApi + '/workflow/case-1')).json()).id, 'case-1');
  const tasks = await post(guiApi + '/workflow/case-1/usertasks?llatcup=false', {});
  assert.deepEqual(tasks.map((entry) => entry.id), ['task-of-case']);
  assert.equal((await call(guiApi + '/workflow/none')).status, 404);
});
