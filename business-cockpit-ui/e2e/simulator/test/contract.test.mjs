// The contract of the simulator: for every operation of the two public OpenAPI files, one request which is fine and one which is not.
// The operations come from the files in specs/, so an operation a newer copy adds has no entry below and fails the test until it has.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createSimulator } from '../src/simulator.ts';
import { bpmsOperations, devShellSpec, operationsOf, refusalOf, requiredFieldsOf } from '../src/specs.ts';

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

test('PKG-054 every operation of the BPMS API has a valid request in this test', () => {
  assert.deepEqual(Object.keys(validBpmsRequests).sort(), bpmsOperations.map((operation) => operation.operationId).sort());
});

test('PKG-054 every operation of the BPMS API takes its valid request with 200', async () => {
  for (const operation of bpmsOperations) {
    const { parameters, body } = validBpmsRequests[operation.operationId];
    assert.equal(refusalOf(operation.bodySchema, body), undefined, `${operation.operationId}: the valid request breaks its own schema`);
    const answer = await send(pathOf(operation, parameters), { method: operation.method, body });
    assert.equal(answer.status, 200, `${operation.operationId}: ${await answer.text()}`);
  }
});

test('PKG-054 every operation of the BPMS API refuses a request without any one of its required fields with 400 which names the field', async () => {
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

test('PKG-054 every operation of the BPMS API refuses a body which is no JSON, and a field of the wrong type, with 400', async () => {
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

test('PKG-054 a report whose path and body name different records is refused with 400 and an empty body', async () => {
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
