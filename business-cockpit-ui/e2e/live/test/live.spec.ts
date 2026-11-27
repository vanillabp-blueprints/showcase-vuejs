import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { userTaskPages } from '../../conformance/setup';
import { cockpitAddress, modulesAddress, RunningCockpit } from '../stack';

const run = promisify(execFile);
const conformanceFolder = join(import.meta.dirname, '../../conformance/dist');
const bpmsApi = `${cockpitAddress}/bpms/api/v1_1`;
// The user and the password of Q-BPMS-API-USER in application-local.yaml.
const bpmsApiLogin = `Basic ${Buffer.from('bpms-api:local-bpms-api-password').toString('base64')}`;

let cockpit: RunningCockpit;

test.beforeAll(async ({}, testInfo) => {
  test.setTimeout(600_000);
  cockpit = new RunningCockpit(testInfo.outputDir);
  try {
    await cockpit.startServices();
    cockpit.startNginxImage();
    cockpit.startModules();
    await cockpit.startBackend();
  } catch (failure) {
    cockpit.stop();
    throw failure;
  }
});

test.afterAll(() => cockpit?.stop());

// What a workflow module does at the cockpit: register with its address, then report a user task.
test('EXT-058 the conformance test of the module kit passes against the running backend, the nginx image and serve.mjs', async ({ page, request }, testInfo) => {
  test.setTimeout(300_000);
  for (const { moduleId, userTaskId } of userTaskPages) {
    await post(request, `/workflow-module/${moduleId}`, { uri: `${modulesAddress}/wm/${moduleId}`, accessibleToGroups: ['clerks'] });
    await post(request, '/usertask/created', {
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
      candidateUsers: ['clerk'],
      assignee: 'clerk',
    });
  }

  // The login at Keycloak, as a person does it; the cookie of the cockpit stays in the context.
  await page.goto(cockpitAddress);
  await page.locator('#username').fill('clerk');
  await page.locator('#password').fill('clerk');
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL(new RegExp(`^${cockpitAddress}/`));
  // The counts come from the lists of the backend, the buttons from the header extensions of the modules.
  await expect(page.getByRole('link', { name: 'All tasks (3)' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'New ride for clerk' })).toHaveCount(3);
  const storageState = testInfo.outputPath('user.json');
  await page.context().storageState({ path: storageState });

  const pages = userTaskPages.map(({ moduleId, userTaskId }) => `${moduleId}=/tasks/${userTaskId}`).join(' ');
  const outcome = await run('node', ['--test', 'cockpit.test.js'], {
    cwd: conformanceFolder,
    env: { ...process.env, BC_COCKPIT_URL: cockpitAddress, BC_USER_TASK_PAGES: pages, BC_STORAGE_STATE: storageState, FORCE_COLOR: '0' },
  }).catch((failure) => failure as { stdout: string; stderr: string; code: number });

  const report = `${outcome.stdout}\n${outcome.stderr}`;
  expect(report, report).toMatch(/ℹ fail 0/);
  expect(report, report).toMatch(/ℹ pass 19\b/);
  expect((outcome as { code?: number }).code ?? 0, report).toBe(0);
});

const post = async (request: import('@playwright/test').APIRequestContext, path: string, body: object): Promise<void> => {
  const answer = await request.post(bpmsApi + path, { data: body, headers: { Authorization: bpmsApiLogin } });
  if (!answer.ok()) throw new Error(`POST ${path} failed: ${answer.status()} ${await answer.text()}`);
};
