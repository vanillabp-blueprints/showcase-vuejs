// The contract of the simulator: for every operation of the BPMS API and of the dev shell simulator API one request which is
// fine and one which is not, and one request for every operation of the GUI API. The operations come from the OpenAPI files,
// so an operation of a newer cockpit has no entry below and fails the test until it has one.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createSimulator } from '../src/simulator.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bpmsOperations, devShellSpec, guiSpecs, operationsOf, refusalOf, requiredFieldsOf } from '../src/specs.ts';

const simulator = createSimulator();
let address;

before(async () => {
  address = 'http://127.0.0.1:' + (await simulator.listen(0));
});
after(() => simulator.close());

const send = (path, { method = 'GET', body, headers } = {}) =>
  fetch(address + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });

const at = '2026-01-01T08:00:00Z';
const userTaskBody = { id: 'event-1', userTaskId: 'task-1', timestamp: at, bpmnProcessId: 'p', taskDefinition: 'd', title: { en: 'Task' }, uiUriPath: '/form', uiUriType: 'WEBCOMPONENT' };
const lifecycleOfTask = { id: 'event-2', userTaskId: 'task-1', timestamp: at };
const workflowBody = { id: 'event-3', workflowId: 'case-1', timestamp: at, bpmnProcessId: 'p', workflowModuleId: 'm1', uiUriPath: '/form', uiUriType: 'WEBCOMPONENT' };
const lifecycleOfWorkflow = { id: 'event-4', workflowId: 'case-1', timestamp: at };

// One request which the real BPMS API takes, per operation, in an order in which each finds what it needs.
const validBpmsRequests = {
  registerWorkflowModule: { parameters: { id: 'm1' }, body: { id: 'm1', uri: '/wm/m1', accessibleToGroups: [], groupHierarchy: [{ group: 'a', targets: ['b'] }] } },
  userTaskCreatedEvent: { body: userTaskBody },
  userTaskUpdatedEvent: { parameters: { userTaskId: 'task-1' }, body: userTaskBody },
  userTaskSuspendedEvent: { parameters: { userTaskId: 'task-1' }, body: lifecycleOfTask },
  userTaskActivatedEvent: { parameters: { userTaskId: 'task-1' }, body: lifecycleOfTask },
  userTaskCompletedEvent: { parameters: { userTaskId: 'task-1' }, body: userTaskBody },
  userTaskCancelledEvent: { parameters: { userTaskId: 'task-1' }, body: userTaskBody },
  workflowCreatedEvent: { body: workflowBody },
  workflowUpdatedEvent: { parameters: { workflowId: 'case-1' }, body: workflowBody },
  workflowSuspendedEvent: { parameters: { workflowId: 'case-1' }, body: lifecycleOfWorkflow },
  workflowActivatedEvent: { parameters: { workflowId: 'case-1' }, body: lifecycleOfWorkflow },
  workflowCompletedEvent: { parameters: { workflowId: 'case-1' }, body: workflowBody },
  workflowCancelledEvent: { parameters: { workflowId: 'case-1' }, body: workflowBody },
};

const pathOf = (operation, parameters = {}) => operation.path.replace(/\{([^}]+)\}/g, (_, name) => parameters[name]);

test('PKG-070 every operation of the BPMS API has a valid request in this test', () => {
  assert.deepEqual(Object.keys(validBpmsRequests).sort(), bpmsOperations.map((operation) => operation.operationId).sort());
});

test('PKG-070 every operation of the BPMS API takes its valid request with 200', async () => {
  for (const operation of bpmsOperations) {
    const { parameters, body } = validBpmsRequests[operation.operationId];
    assert.equal(refusalOf(operation.bodySchema, body), undefined, `${operation.operationId}: the valid request breaks its own schema`);
    const answer = await send(pathOf(operation, parameters), { method: operation.method, body });
    assert.equal(answer.status, 200, `${operation.operationId}: ${await answer.text()}`);
  }
});

test('PKG-070 every operation of the BPMS API refuses a request without any one of its required fields with 400 which names the field', async () => {
  for (const operation of bpmsOperations) {
    const { parameters, body } = validBpmsRequests[operation.operationId];
    const required = requiredFieldsOf(operation.bodySchema);
    assert.ok(required.length > 0, operation.operationId);
    for (const field of required) {
      const answer = await send(pathOf(operation, parameters), { method: operation.method, body: { ...body, [field]: undefined } });
      assert.equal(answer.status, 400, `${operation.operationId} without ${field}`);
      assert.match(await answer.text(), new RegExp(`^The request is not valid: .*'${field}' is missing`), `${operation.operationId} without ${field}`);
    }
  }
});

test('PKG-070 every operation of the BPMS API refuses a body which is no JSON, and a field of the wrong type, with 400', async () => {
  for (const operation of bpmsOperations) {
    const { parameters, body } = validBpmsRequests[operation.operationId];
    const path = pathOf(operation, parameters);
    const noJson = await fetch(address + path, { method: operation.method, headers: { 'content-type': 'application/json' }, body: '{nope' });
    assert.equal(noJson.status, 400, `${operation.operationId} no JSON`);
    const wrongField = 'timestamp' in body ? { timestamp: 42 } : { accessibleToGroups: 'everybody' };
    const wrongType = await send(path, { method: operation.method, body: { ...body, ...wrongField } });
    assert.equal(wrongType.status, 400, `${operation.operationId} wrong type`);
  }
});

test('PKG-070 a report whose path and body name different records is refused with 400 and an empty body', async () => {
  const idInPath = bpmsOperations.filter((operation) => operation.parameterNames.length > 0);
  for (const operation of idInPath) {
    const { body } = validBpmsRequests[operation.operationId];
    const otherId = Object.fromEntries(operation.parameterNames.map((name) => [name, 'another-record']));
    const answer = await send(pathOf(operation, otherId), { method: operation.method, body });
    assert.equal(answer.status, 400, operation.operationId);
    assert.equal(await answer.text(), '', operation.operationId);
  }
});

// The operations of the dev shell simulator API: a request which works, and one which the file answers with 4xx.
const devShellRequests = {
  getLastReportOfUserTask: { valid: ['/simulator-api/usertask/task-1/report'], invalid: ['/simulator-api/usertask/unknown/report', 404] },
  getWorkflowModulesOfUser: { valid: ['/simulator-api/workflow-module?user=john'], invalid: ['/simulator-api/workflow-module?user=nobody', 404] },
  allUsersIds: { valid: ['/dev-shell/user/all/id'], invalid: undefined },
  allUsers: { valid: ['/dev-shell/user/all'], invalid: undefined },
  getUser: { valid: ['/dev-shell/user/', { headers: { cookie: 'COOKIE' } }], invalid: ['/dev-shell/user/', 404] },
  getUserDetails: { valid: ['/dev-shell/user/details', { headers: { cookie: 'COOKIE' } }], invalid: ['/dev-shell/user/details', 404] },
  getUserById: { valid: ['/dev-shell/user/jane'], invalid: ['/dev-shell/user/nobody', 404] },
  changeUser: { valid: ['/dev-shell/user/jane', { method: 'POST' }], invalid: ['/dev-shell/user/nobody', 404, { method: 'POST' }] },
};

const devShellOperations = operationsOf(devShellSpec);

test('PKG-054 every operation of the dev shell simulator API has a request in this test', () => {
  assert.deepEqual(Object.keys(devShellRequests).sort(), devShellOperations.map((operation) => operation.operationId).sort());
});

test('PKG-054 every operation of the dev shell simulator API takes its valid request, and refuses its invalid one with the status of the file', async () => {
  const cookie = (await send('/dev-shell/user/jane', { method: 'POST' })).headers.get('set-cookie').split(';')[0];
  const withCookie = (options = {}) => ({ ...options, headers: { cookie } });
  const documentedStatuses = Object.fromEntries(
    Object.values(devShellSpec.paths).flatMap((methods) => Object.values(methods)).map((operation) => [operation.operationId, Object.keys(operation.responses)]),
  );
  for (const operation of devShellOperations) {
    const { valid, invalid } = devShellRequests[operation.operationId];
    const [validPath, validOptions] = valid;
    const answer = await send(validPath, validOptions?.headers ? withCookie(validOptions) : validOptions);
    assert.equal(answer.status, 200, `${operation.operationId}: ${await answer.text()}`);
    if (invalid) {
      const [invalidPath, status, options] = invalid;
      const refused = await send(invalidPath, options);
      assert.equal(refused.status, status, operation.operationId);
      assert.ok(documentedStatuses[operation.operationId].includes(String(status)), `${operation.operationId} documents ${status}`);
    }
  }
});

test('PKG-054 changeUser answers 400 for an empty id, as its file says', async () => {
  assert.equal((await send('/dev-shell/user/', { method: 'POST' })).status, 400);
});

// What the update stream makes unnecessary: the user interface reads the page of a list again instead.
const neverAsked = ['getUserTasksUpdate', 'getWorkflowsUpdate', 'deleteSettingOfCurrentUser'];
const json = (method, body) => ({ method, body });

// One request per operation of the GUI API, with the status of its file. A list in the place of one request is asked in order.
const guiRequests = {
  appInformation: ['/app/info'],
  currentUser: ['/app/current-user'],
  putSettingOfCurrentUser: ['/app/current-user/settings/bc:theme', json('PUT', { chosen: 'dark' }), 204],
  getSettingOfCurrentUser: ['/app/current-user/settings/bc:theme'],
  getGroupHierarchyOfCurrentUser: ['/app/current-user/group-hierarchy'],
  getUpdates: ['/updates'],
  markTasksAsRead: ['/usertask/mark-as-read', json('PATCH', { userTaskIds: ['open-task'] })],
  markTaskAsRead: ['/usertask/open-task/mark-as-read?unread=true', { method: 'PATCH' }],
  assignTasks: ['/usertask/assign?userId=joe', json('PATCH', { userTaskIds: ['open-task'] })],
  assignTask: ['/usertask/open-task/assign?userId=joe', { method: 'PATCH' }],
  claimTasks: ['/usertask/claim', json('PATCH', { userTaskIds: ['open-task'] })],
  claimTask: ['/usertask/open-task/claim', { method: 'PATCH' }],
  setFollowUpDate: ['/usertask/open-task/follow-up-date', json('PATCH', { timestamp: at })],
  setUserTasksNote: ['/usertask/note', json('PATCH', { userTaskIds: ['open-task'], text: 'for all' })],
  setUserTaskNote: ['/usertask/open-task/note', json('PATCH', { text: 'for one' })],
  countUserTasks: ['/usertask/count', json('POST', { filters: [{ key: 'a', mode: 'All' }] })],
  getUserTask: ['/usertask/open-task'],
  getUserTasks: ['/usertask', json('POST', { pageNumber: 0, pageSize: 20 })],
  getUserTaskKwicResults: ['/usertask?query=op', json('OPTIONS', {})],
  findUsers: ['/user?query=doe&limit=2', { method: 'POST' }],
  getUserTasksOfWorkflow: ['/workflow/open-case/usertasks', json('POST', {})],
  getWorkflows: ['/workflow', json('POST', { pageNumber: 0, pageSize: 20 })],
  getKwicResults: ['/workflow?query=op', json('OPTIONS', {})],
  setWorkflowsNote: ['/workflow/note', json('PATCH', { workflowIds: ['open-case'], text: 'for all' })],
  setWorkflowNote: ['/workflow/open-case/note', json('PATCH', { text: 'for one' })],
  countWorkflows: ['/workflow/count', json('POST', { filters: [{ key: 'a', mode: 'All' }] })],
  getWorkflow: ['/workflow/open-case'],
  getWorkflowModule: ['/workflow-module/m-of-jane'],
  getWorkflowModules: ['/workflow-module'],
  getNotificationMedia: ['/notifications/media'],
  saveNotificationConfiguration: ['/notifications/config', json('PUT', { globalAllViaMedium: { email: true } })],
  getNotificationConfiguration: ['/notifications/config'],
  saveRecipientConfiguration: ['/notifications/recipient-config/email', json('PUT', { emailAddress: 'jane@example.com' })],
  getRecipientConfiguration: ['/notifications/recipient-config'],
  getNotificationWorkflows: ['/notifications/workflows'],
};

const operationIdsOfTheGuiApi = guiSpecs.flatMap((spec) => Object.values(spec.paths)).flatMap((methods) => Object.values(methods)).map((operation) => operation.operationId).filter(Boolean);

test('PKG-070 every operation of the GUI API has a request in this test, apart from the ones no code of this repository asks', () => {
  assert.deepEqual([...Object.keys(guiRequests), ...neverAsked].sort(), operationIdsOfTheGuiApi.sort());
  const root = join(import.meta.dirname, '../../..');
  const sources = ['packages/ui/src', 'packages/bc-module-host/src', 'packages/bc-dev-shell-vue/src', 'packages/bc-dev-shell-react/src', 'packages/bc-dev-shell-angular/src']
    .flatMap((folder) => readdirSync(join(root, folder), { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile() && !entry.parentPath.includes('generated'));
  assert.ok(sources.length > 50);
  for (const { parentPath, name } of sources) {
    const source = readFileSync(join(parentPath, name), 'utf8');
    for (const operationId of neverAsked) assert.equal(source.includes(`.${operationId}(`), false, `${name} asks ${operationId}`);
  }
});

const signedInAsJane = async () => (await send('/dev-shell/user/jane', { method: 'POST' })).headers.get('set-cookie').split(';')[0];

const setUpOneOpenTask = async () => {
  await send('/bpms/api/v1_1/workflow-module/m-of-jane', { method: 'POST', body: { id: 'm-of-jane', uri: '/wm/m-of-jane', accessibleToGroups: ['LOAN_OFFICERS'] } });
  await send('/bpms/api/v1_1/workflow/created', { method: 'POST', body: { ...workflowBody, workflowId: 'open-case' } });
  await send('/bpms/api/v1_1/usertask/created', { method: 'POST', body: { ...userTaskBody, title: { en: 'Open' }, userTaskId: 'open-task', workflowId: 'open-case' } });
};

test('PKG-070 every call of the GUI API is answered below the path of the cockpit and below the one of the dev shells', async () => {
  await setUpOneOpenTask();
  const cookie = await signedInAsJane();
  const ofTheCockpitAlone = ['appInformation', 'getUpdates'];
  for (const base of ['/gui/api/v1', '/official-api/gui/api/v1']) {
    for (const [operationId, [path, options = {}, status = 200]] of Object.entries(guiRequests)) {
      if (base !== '/gui/api/v1' && ofTheCockpitAlone.includes(operationId)) continue;
      const answer = await send(base + path, { ...options, headers: { cookie } });
      assert.equal(answer.status, status, `${base}: ${operationId}`);
      await answer.body?.cancel();
    }
  }
});

test('PKG-070 the actions of a user change the task, and an ended or suspended one refuses them with 409', async () => {
  await setUpOneOpenTask();
  const cookie = await signedInAsJane();
  const act = (path, body) => send(`/gui/api/v1/usertask${path}`, { method: 'PATCH', body, headers: { cookie } });
  const read = async (id) => (await send(`/gui/api/v1/usertask/${id}`)).json();

  await act('/open-task/claim');
  await act('/open-task/assign?userId=joe');
  await act('/open-task/note', { text: 'call back' });
  const changed = await read('open-task');
  assert.equal(changed.assignee.displayShort, 'Doe, J.');
  assert.deepEqual(changed.candidateUsers.map(({ id }) => id), ['joe']);
  assert.equal(changed.note, 'call back');
  await act('/open-task/claim?unclaim=true');
  assert.equal((await read('open-task')).assignee, undefined);

  await send('/bpms/api/v1_1/usertask/open-task/suspended', { method: 'POST', body: { ...lifecycleOfTask, userTaskId: 'open-task' } });
  assert.equal((await act('/open-task/claim')).status, 409);
  assert.equal((await act('/open-task/note', { text: 'still possible' })).status, 200);
  await send('/bpms/api/v1_1/usertask/open-task/completed', { method: 'POST', body: { ...userTaskBody, userTaskId: 'open-task' } });
  assert.equal((await act('/open-task/note', { text: 'too late' })).status, 409);
  assert.equal((await act('/claim', { userTaskIds: ['open-task', 'unknown'] })).status, 409);
  assert.equal((await act('/claim', { userTaskIds: ['unknown'] })).status, 200);
  assert.equal((await act('/unknown/claim')).status, 404);
});
