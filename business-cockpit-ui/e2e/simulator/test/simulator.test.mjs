import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createSimulator, defaultUsers } from '../src/simulator.ts';

const simulator = createSimulator([
  ...defaultUsers,
  { id: 'anna', groups: ['clerks'] },
  { id: 'ben', groups: ['others'] },
  { id: 'insider', groups: ['late-group'] },
]);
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
    body: JSON.stringify({ id, uri: '/wm/' + id, accessibleToGroups }),
  });
const cookieOf = (answer) => (answer.headers.get('set-cookie') ?? '').split(';')[0];
const signIn = async (id) => cookieOf(await call('/dev-shell/user/' + id, { method: 'POST' }));
const idsOfVisibleModules = async (cookie) =>
  (await (await call('/official-api/gui/api/v1/workflow-module', { headers: { cookie } })).json()).modules.map((module) => module.id).sort();

test('PKG-054 the simulator answers the GUI API under /gui/api/v1', async () => {
  const information = await (await call('/gui/api/v1/app/info')).json();
  assert.equal(information.titleShort, 'Cockpit');
});

test('PKG-054 the simulator answers an unknown path with 404', async () => {
  assert.equal((await call('/gui/api/v1/nothing')).status, 404);
});

test('PKG-054 a module of the BPMS API shows in the official GUI API only for a user in its groups, and one without groups for nobody', async () => {
  await registerModule('module-of-nobody', []);
  await registerModule('module-without-the-field', undefined);
  await registerModule('module-of-the-clerks', ['clerks']);
  assert.deepEqual(await idsOfVisibleModules(), []);
  assert.deepEqual(await idsOfVisibleModules(await signIn('anna')), ['module-of-the-clerks']);
  assert.deepEqual(await idsOfVisibleModules(await signIn('ben')), []);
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

const reportUserTask = (id, timestamp, more = {}) =>
  call('/bpms/api/v1_1/usertask/created', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'event-' + id, userTaskId: id, timestamp, workflowModuleId: 'm', bpmnProcessId: 'p', taskDefinition: 'd', title: { en: id }, uiUriPath: '/x', uiUriType: 'WEBCOMPONENT', ...more }),
  });
const reportWorkflow = (id, timestamp, more = {}) =>
  call('/bpms/api/v1_1/workflow/created', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'event-' + id, workflowId: id, timestamp, workflowModuleId: 'm', bpmnProcessId: 'p', title: { en: 'case' }, uiUriPath: '/x', uiUriType: 'WEBCOMPONENT', ...more }),
  });
const sendReport = (path, body) => call('/bpms/api/v1_1' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('DS-003 the official GUI API lists the user tasks reported at the BPMS API, newest first, in blocks', async () => {
  await reportUserTask('old', '2026-01-01T00:00:00Z');
  await reportUserTask('new', '2026-02-01T00:00:00Z');
  await reportUserTask('middle', '2026-01-15T00:00:00Z');

  const first = await post(guiApi + '/usertask', { pageNumber: 0, pageSize: 2 });
  assert.deepEqual(first.userTasks.map((entry) => entry.id), ['new', 'middle']);
  assert.equal(first.page.totalElements, 3);
  assert.equal(first.page.totalPages, 2);
  const second = await post(guiApi + '/usertask', { pageNumber: 1, pageSize: 2 });
  assert.deepEqual(second.userTasks.map((entry) => entry.id), ['old']);

  const middle = await (await call(guiApi + '/usertask/middle')).json();
  assert.equal(middle.title.en, 'middle');
  assert.equal(middle.createdAt, '2026-01-15T00:00:00Z');
  assert.equal(middle.uiUri, '/x');
  assert.equal(middle.workflowModuleUri, '/wm/m');
  assert.equal((await call(guiApi + '/usertask/unknown')).status, 404);
});

test('DS-003 the official GUI API answers one case and the user tasks of a case reported at the BPMS API', async () => {
  const when = '2026-03-01T00:00:00Z';
  await reportWorkflow('case-1', when);
  await reportUserTask('task-of-case', when, { workflowId: 'case-1' });

  assert.equal((await post(guiApi + '/workflow', { pageNumber: 0, pageSize: 20 })).workflows[0].id, 'case-1');
  assert.equal((await (await call(guiApi + '/workflow/case-1')).json()).id, 'case-1');
  const tasks = await post(guiApi + '/workflow/case-1/usertasks?llatcup=false', {});
  assert.deepEqual(tasks.map((entry) => entry.id), ['task-of-case']);
  assert.equal((await call(guiApi + '/workflow/none')).status, 404);
});

test('PKG-054 a user task is ended by a completed report, and an end which comes first creates the task at its createdAt', async () => {
  await reportUserTask('ends', '2026-04-01T00:00:00Z');
  await sendReport('/usertask/ends/completed', { id: 'event-end', userTaskId: 'ends', timestamp: '2026-04-02T00:00:00Z', bpmnProcessId: 'p', taskDefinition: 'd', title: { en: 'ends' }, uiUriPath: '/x', uiUriType: 'WEBCOMPONENT' });
  const ended = await (await call(guiApi + '/usertask/ends')).json();
  assert.equal(ended.endReason, 'COMPLETED');
  assert.equal(ended.endedAt, '2026-04-02T00:00:00Z');
  assert.equal(ended.createdAt, '2026-04-01T00:00:00Z');

  await sendReport('/usertask/overtaken/cancelled', { id: 'event-end', userTaskId: 'overtaken', timestamp: '2026-04-05T00:00:00Z', createdAt: '2026-04-03T00:00:00Z', bpmnProcessId: 'p', taskDefinition: 'd', title: { en: 'o' }, uiUriPath: '/x', uiUriType: 'WEBCOMPONENT' });
  const overtaken = await (await call(guiApi + '/usertask/overtaken')).json();
  assert.equal(overtaken.endReason, 'CANCELLED');
  assert.equal(overtaken.createdAt, '2026-04-03T00:00:00Z');
});

test('PKG-054 assignee and candidates are read from the first report only, an update changes the title', async () => {
  await reportUserTask('who', '2026-05-01T00:00:00Z', { assignee: 'john', candidateGroups: ['ADMIN'] });
  await sendReport('/usertask/who/updated', { id: 'event-up', userTaskId: 'who', timestamp: '2026-05-02T00:00:00Z', bpmnProcessId: 'p', taskDefinition: 'd', title: { en: 'renamed' }, uiUriPath: '/x', uiUriType: 'WEBCOMPONENT', assignee: 'jane' });
  const task = await (await call(guiApi + '/usertask/who')).json();
  assert.equal(task.title.en, 'renamed');
  assert.equal(task.assignee.id, 'john');
  assert.deepEqual(task.candidateGroups.map((group) => group.id), ['ADMIN']);
});

test('PKG-054 a suspension keeps its first moment, an activation removes it, and a younger report wins over an older one', async () => {
  await reportUserTask('sleeps', '2026-06-01T00:00:00Z');
  const lifecycle = (id, timestamp, initiator) => ({ id: 'event-' + timestamp, userTaskId: id, timestamp, initiator });
  await sendReport('/usertask/sleeps/suspended', lifecycle('sleeps', '2026-06-02T00:00:00Z', 'john'));
  await sendReport('/usertask/sleeps/suspended', lifecycle('sleeps', '2026-06-03T00:00:00Z', 'jane'));
  let task = await (await call(guiApi + '/usertask/sleeps')).json();
  assert.equal(task.suspendedAt, '2026-06-02T00:00:00Z');
  assert.equal(task.suspendedBy, 'john');

  await sendReport('/usertask/sleeps/activated', lifecycle('sleeps', '2026-06-04T00:00:00Z', 'joe'));
  await sendReport('/usertask/sleeps/suspended', lifecycle('sleeps', '2026-06-03T12:00:00Z', 'jane'));
  task = await (await call(guiApi + '/usertask/sleeps')).json();
  assert.equal(task.suspendedAt, undefined);
  assert.equal(task.suspendedBy, 'joe');

  assert.equal((await sendReport('/usertask/never-reported/suspended', lifecycle('never-reported', '2026-06-04T00:00:00Z'))).status, 200);
  assert.equal((await call(guiApi + '/usertask/never-reported')).status, 404);
});

test('PKG-054 the report endpoint of the simulator hands out the last creating, updating or ending report as it came, not a suspension', async () => {
  await reportUserTask('seen', '2026-07-01T00:00:00Z', { excludedCandidateUsers: ['joe'], admittedUsers: ['jane'] });
  await sendReport('/usertask/seen/suspended', { id: 'event-s', userTaskId: 'seen', timestamp: '2026-07-02T00:00:00Z' });
  const report = await (await call('/simulator-api/usertask/seen/report')).json();
  assert.equal(report.id, 'event-seen');
  assert.deepEqual(report.excludedCandidateUsers, ['joe']);
  assert.deepEqual(report.admittedUsers, ['jane']);
});

test('PKG-054 a case is ended by a completed report, and suspended and activated again', async () => {
  await reportWorkflow('flow', '2026-08-01T00:00:00Z');
  await sendReport('/workflow/flow/suspended', { id: 'e1', workflowId: 'flow', timestamp: '2026-08-02T00:00:00Z', initiator: 'john' });
  assert.equal((await (await call(guiApi + '/workflow/flow')).json()).suspendedBy, 'john');
  await sendReport('/workflow/flow/completed', { id: 'e2', workflowId: 'flow', timestamp: '2026-08-03T00:00:00Z', bpmnProcessId: 'p', workflowModuleId: 'm', uiUriPath: '/x', uiUriType: 'WEBCOMPONENT' });
  const ended = await (await call(guiApi + '/workflow/flow')).json();
  assert.equal(ended.endReason, 'COMPLETED');
  assert.equal(ended.suspendedBy, 'john');
});

test('PKG-054 the groups of a user are completed by the group hierarchies of the registered modules', async () => {
  await call('/bpms/api/v1_1/workflow-module/hierarchy-module', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'hierarchy-module', uri: '/wm/hierarchy-module', accessibleToGroups: ['seniors'], groupHierarchy: [{ group: 'clerks', targets: ['seniors'] }] }),
  });
  assert.ok((await idsOfVisibleModules(await signIn('anna'))).includes('hierarchy-module'));
  assert.ok(!(await idsOfVisibleModules(await signIn('ben'))).includes('hierarchy-module'));
  const listed = await (await call('/simulator-api/workflow-module?user=anna')).json();
  assert.ok(listed.modules.some((module) => module.id === 'hierarchy-module'));
});

test('DS-012 the simulator offers its users and a pick sets the login cookie with a signed token', async () => {
  assert.deepEqual(await (await call('/dev-shell/user/all/id')).json(), [...defaultUsers.map((user) => user.id), 'anna', 'ben', 'insider']);
  assert.equal((await (await call('/dev-shell/user/all')).json())[0].groups.join(), 'ADMIN,RISK_ASSESSMENT,CUSTOMER_SERVICE');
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

test('PKG-071 a person has the names the user directory of the cockpit gives', async () => {
  const user = await (await call(guiApi + '/app/current-user', { headers: { cookie: await signIn('jane') } })).json();
  assert.equal(user.display, 'Doe, Jane');
  assert.equal(user.displayShort, 'Doe, J.');
});

test('DS-011 current-user answers the user of the cookie with the groups, and ignores a token it did not sign', async () => {
  const cookie = cookieOf(await call('/dev-shell/user/john', { method: 'POST' }));
  const user = await (await call(guiApi + '/app/current-user', { headers: { cookie } })).json();
  assert.equal(user.id, 'john');
  assert.deepEqual(user.groups.map((group) => group.id), ['ADMIN', 'RISK_ASSESSMENT', 'CUSTOMER_SERVICE']);
  const forgedPayload = Buffer.from(JSON.stringify({ sub: 'mallory', groups: ['ADMIN'] })).toString('base64url');
  const forged = await call(guiApi + '/app/current-user', { headers: { cookie: `bc=e30.${forgedPayload}.bad` } });
  assert.equal(forged.status, 401);
  assert.doesNotMatch(await forged.text(), /mallory/);
});

test('DS-011 current-user answers 401 when nobody is signed in', async () => {
  assert.equal((await call(guiApi + '/app/current-user')).status, 401);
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
  const outsider = await signIn('ben');
  assert.equal((await call(guiApi + '/workflow-module/late-module', { headers: { cookie: outsider } })).status, 404);
  const insider = await signIn('insider');
  const answer = await call(guiApi + '/workflow-module/late-module', { headers: { cookie: insider } });
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { id: 'late-module', version: 0, uri: '/wm/late-module' });
  assert.equal((await call(guiApi + '/workflow-module/never-registered', { headers: { cookie: insider } })).status, 404);
});

test('PKG-054 a module which registers again gets the next version', async () => {
  await registerModule('again-module', ['clerks']);
  await registerModule('again-module', ['clerks']);
  const modules = (await (await call(guiApi + '/workflow-module', { headers: { cookie: await signIn('anna') } })).json()).modules;
  assert.equal(modules.find((module) => module.id === 'again-module').version, 1);
});

test('Q-DRAFT-DEV-SHELL-USER the simulator follows the dev shell file: no PUT, and an unknown user is a 404', async () => {
  assert.equal((await call('/dev-shell/user/john', { method: 'PUT' })).status, 404);
  assert.equal((await call('/dev-shell/user/stranger?groups=clerks', { method: 'POST' })).status, 404);
});
