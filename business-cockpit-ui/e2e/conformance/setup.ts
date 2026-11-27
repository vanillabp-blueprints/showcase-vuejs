import type { APIRequestContext } from '@playwright/test';

export const simulatorAddress = 'http://127.0.0.1:8085';
export const cockpitAddress = 'http://127.0.0.1:5180';

export const TEST_USER = 'conformance-tester';
export const TEST_GROUP = 'CONFORMANCE';

export const userTaskPages = [
  { moduleId: 'react-module', userTaskId: '4711' },
  { moduleId: 'vue-module', userTaskId: '4712' },
  { moduleId: 'angular-module', userTaskId: '4713' },
];

// What a workflow module does at the cockpit, done at the simulator: register, then report a user task.
// The simulator keeps its data in memory only, so every run of the tests does it again.
export const setUpTheConformanceData = async (request: APIRequestContext): Promise<void> => {
  for (const { moduleId, userTaskId } of userTaskPages) {
    await post(request, `/bpms/api/v1_1/workflow-module/${moduleId}`, { id: moduleId, uri: `/wm/${moduleId}/`, accessibleToGroups: [TEST_GROUP] });
    await post(request, '/bpms/api/v1_1/usertask/created', {
      id: `reported-${userTaskId}`,
      userTaskId,
      workflowId: `ride-${userTaskId}`,
      timestamp: '2026-01-01T08:00:00Z',
      workflowModuleId: moduleId,
      bpmnProcessId: 'TaxiRide',
      taskDefinition: 'confirmRide',
      uiUriType: 'ES_MODULES',
      uiUriPath: '/bc-manifest.json',
      title: { en: 'Confirm ride' },
      candidateUsers: [TEST_USER],
      // Claiming is hard to prove through a form that fills in first: the test user holds the task already.
      assignee: TEST_USER,
    });
  }
};

/** Signs the test user in at the simulator; the login cookie stays in the context, for `storageState`. */
export const signInTheTestUser = async (request: APIRequestContext): Promise<void> => {
  const answer = await request.post(`${simulatorAddress}/dev-shell/user/${TEST_USER}`);
  if (!answer.ok()) throw new Error(`the simulator did not sign in ${TEST_USER}: ${answer.status()}`);
};

const post = async (request: APIRequestContext, path: string, body: object): Promise<void> => {
  const answer = await request.post(simulatorAddress + path, { data: body });
  if (!answer.ok()) throw new Error(`POST ${path} failed: ${answer.status()} ${await answer.text()}`);
};
