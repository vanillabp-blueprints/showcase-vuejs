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

const cookieOf = (answer) => (answer.headers.get('set-cookie') ?? '').split(';')[0];

test('DS-012 the simulator offers its users and a pick sets the login cookie with a signed token', async () => {
  assert.deepEqual(await (await call('/dev-shell/user/all/id')).json(), ['john', 'jane', 'joe']);
  assert.equal((await (await call('/dev-shell/user/all')).json())[0].groups.join(), 'ADMIN,RISK_ASSESSMENT');
  const picked = await call('/dev-shell/user/jane', { method: 'POST' });
  const cookie = cookieOf(picked);
  assert.match(cookie, /^bc=[\w-]+\.[\w-]+\.[\w-]+$/);
  assert.equal(JSON.parse(Buffer.from(cookie.split('.')[1], 'base64url')).sub, 'jane');
  assert.equal(await (await call('/dev-shell/user/', { headers: { cookie } })).text(), 'jane');
  assert.equal((await call('/dev-shell/user/nobody', { method: 'POST' })).status, 404);
});

test('DS-012 the id --- signs out and removes the cookie', async () => {
  const answer = await call('/dev-shell/user/---', { method: 'POST' });
  assert.match(answer.headers.get('set-cookie'), /^bc=; .*Max-Age=0/);
});

test('DS-011 current-user answers the user of the cookie with the groups, and ignores a token it did not sign', async () => {
  const cookie = cookieOf(await call('/dev-shell/user/john', { method: 'POST' }));
  const user = await (await call(guiApi + '/app/current-user', { headers: { cookie } })).json();
  assert.equal(user.id, 'john');
  assert.deepEqual(user.groups.map((group) => group.id), ['ADMIN', 'RISK_ASSESSMENT']);
  const forgedPayload = Buffer.from(JSON.stringify({ sub: 'mallory', groups: ['ADMIN'] })).toString('base64url');
  const forged = await call(guiApi + '/app/current-user', { headers: { cookie: `bc=e30.${forgedPayload}.bad` } });
  assert.doesNotMatch(await forged.text(), /mallory/);
});

const reportedEvent = (more = {}) => ({
  id: 'event-1', userTaskId: 'task-1', workflowId: 'case-1', timestamp: '2026-01-01T08:00:00Z', workflowModuleId: 'open-module',
  bpmnProcessId: 'p', taskDefinition: 'd', uiUriType: 'ES_MODULES', uiUriPath: '/bc-manifest.json', title: { en: 'Reported' }, ...more,
});
const reportAtBpmsApi = (event) =>
  call('/bpms/api/v1_1/usertask/created', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(event) });

test('EXT-058 the BPMS API of the simulator refuses a user task without userTaskId, id or title, as the real one does', async () => {
  for (const missing of ['userTaskId', 'id', 'title']) {
    const answer = await reportAtBpmsApi({ ...reportedEvent(), [missing]: undefined });
    assert.equal(answer.status, 400, missing);
    assert.match(await answer.text(), new RegExp(`'${missing}' is missing`));
  }
});

test('EXT-058 a user task reported at the BPMS API has the userTaskId as its id, the event id is another thing', async () => {
  assert.equal((await reportAtBpmsApi(reportedEvent())).status, 200);
  const one = await (await call('/official-api/gui/api/v1/usertask/task-1')).json();
  assert.equal(one.id, 'task-1');
  assert.equal((await call('/official-api/gui/api/v1/usertask/event-1')).status, 404);
});

test('EXT-058 the official GUI API answers one module by its id, and refuses it for a user outside its groups', async () => {
  await registerModule('late-module', ['late-group']);
  await call('/dev-shell/user/outsider?groups=others', { method: 'PUT' });
  assert.equal((await call(guiApi + '/workflow-module/late-module')).status, 404);
  await call('/dev-shell/user/insider?groups=late-group', { method: 'PUT' });
  const answer = await call(guiApi + '/workflow-module/late-module');
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { id: 'late-module', version: 1, uri: '/wm/late-module' });
  assert.equal((await call(guiApi + '/workflow-module/never-registered')).status, 404);
});
