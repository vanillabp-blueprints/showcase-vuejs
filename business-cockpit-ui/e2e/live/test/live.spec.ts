import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, type Page, test } from '@playwright/test';
import { userTaskPages } from '../../conformance/setup';
import { blueprintAddress, cockpitAddress, modulesAddress, RunningCockpit } from '../stack';

const run = promisify(execFile);
const conformanceFolder = join(import.meta.dirname, '../../conformance/dist');
const bpmsApi = `${cockpitAddress}/bpms/api/v1_1`;
// The user and the password of Q-BPMS-API-USER in application-local.yaml.
const bpmsApiLogin = `Basic ${Buffer.from('bpms-api:local-bpms-api-password').toString('base64')}`;

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 30_000 });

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
    await post(request, `/workflow-module/${moduleId}`, { id: moduleId, uri: `${modulesAddress}/wm/${moduleId}`, accessibleToGroups: ['clerks'] });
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
  await logIn(page, 'clerk');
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

// The login at Keycloak, as a person does it: the password of every local user equals the name.
const logIn = async (page: Page, user: string): Promise<void> => {
  await page.goto(cockpitAddress);
  await page.locator('#username').fill(user);
  await page.locator('#password').fill(user);
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL(new RegExp(`^${cockpitAddress}/`));
};

// A blueprint application is one process which registers the module `loan-approval`, so they run one after the other.
const startedLoanRequest = async (request: import('@playwright/test').APIRequestContext, amount: number): Promise<string> => {
  const answer = await request.get(`${blueprintAddress}/loan-approval/api/loan-requests/start?amount=${amount}`);
  expect(answer.ok()).toBe(true);
  return (await answer.text()).trim();
};

// The page of the row which shows the business id, opened the way the cockpit opens it for the user.
const openRowOf = async (page: Page, list: string, businessId: string): Promise<void> => {
  await page.goto(`${cockpitAddress}${list}`);
  const row = page.locator('tr, [role="row"]').filter({ hasText: businessId });
  await expect(row.first()).toBeVisible({ timeout: 60_000 });
  await page.goto(`${cockpitAddress}${await row.first().locator('a').first().getAttribute('href')}`);
};

test('EXT-058 the user task blueprint: its form loads, claims, completes, and the next task of the case shows what the first one saved', async ({ page, request }) => {
  test.setTimeout(900_000);
  await cockpit.startBlueprint('cockpit-user-task-application');
  try {
    const loanRequestId = await startedLoanRequest(request, 5000);
    await logIn(page, 'clerk');
    // The list shows the task with the columns of the module, which the module reported through the real BPMS API.
    await page.goto(`${cockpitAddress}/tasks`);
    const row = page.locator('tr, [role="row"]').filter({ hasText: loanRequestId });
    await expect(row.getByText('Assess risk')).toBeVisible({ timeout: 60_000 });
    await expect(row.getByText('Loan approval')).toBeVisible();

    await openRowOf(page, '/tasks', loanRequestId);
    await expect(page.getByText('Loan request')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('5,000')).toBeVisible();
    await page.getByRole('button', { name: 'Claim', exact: true }).first().click();
    // The form is drawn again when the claim arrives; what was typed before would be lost.
    await expect(page.getByRole('button', { name: 'Give back' })).toBeVisible();
    await page.getByLabel('Risk assessment').fill('Low risk');
    await page.getByRole('button', { name: 'Complete' }).click();
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();

    // The module completed the task and created the next one: its column shows the assessment of the first.
    await page.goto(`${cockpitAddress}/tasks`);
    const next = page.locator('tr, [role="row"]').filter({ hasText: loanRequestId });
    await expect(next.getByText('Check documents')).toBeVisible({ timeout: 60_000 });
    await expect(next.getByText('Low risk')).toBeVisible();
  } finally {
    cockpit.stopBlueprint('cockpit-user-task-application');
  }
});

test('EXT-058 the case page blueprint: the list of cases has its columns, the page shows the open task, the data and the action', async ({ page, request }) => {
  test.setTimeout(900_000);
  await cockpit.startBlueprint('cockpit-workflow-details-application');
  try {
    const loanRequestId = await startedLoanRequest(request, 7000);
    await logIn(page, 'clerk');
    await page.goto(`${cockpitAddress}/workflows`);
    const row = page.locator('tr, [role="row"]').filter({ hasText: loanRequestId });
    await expect(row.getByText('Jane Doe')).toBeVisible({ timeout: 60_000 });
    await expect(row.getByText('REQUESTED')).toBeVisible();

    await openRowOf(page, '/workflows', loanRequestId);
    await expect(page.getByText('Open user tasks')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Review loan request')).toBeVisible();
    await expect(page.getByText('7,000')).toBeVisible();
    await page.getByRole('button', { name: 'Withdraw loan request' }).click();

    // The module ended the case; the cockpit lists it as done.
    await page.goto(`${cockpitAddress}/workflows`);
    await page.getByRole('button', { name: /^Done/ }).click();
    await expect(page.locator('tr, [role="row"]').filter({ hasText: loanRequestId })).toBeVisible({ timeout: 60_000 });
  } finally {
    cockpit.stopBlueprint('cockpit-workflow-details-application');
  }
});

test('EXT-058 the header blueprint: the button shows to a loan officer only, and its start form starts a case', async ({ page, browser }) => {
  test.setTimeout(900_000);
  await cockpit.startBlueprint('cockpit-header-extension-application');
  try {
    // The module lists itself for LOAN_APPROVAL_USERS only, so the clerk gets neither the module nor its button.
    const clerksPage = await browser.newPage();
    await logIn(clerksPage, 'clerk');
    await clerksPage.goto(`${cockpitAddress}/tasks`);
    await expect(clerksPage.getByRole('link', { name: /^All tasks \(/ })).toBeVisible({ timeout: 30_000 });
    await expect(clerksPage.getByRole('button', { name: 'Request a loan' })).toHaveCount(0);
    await clerksPage.close();

    await logIn(page, 'officer');
    await page.goto(`${cockpitAddress}/tasks`);
    await page.getByRole('button', { name: 'Request a loan' }).click({ timeout: 60_000 });
    await page.getByLabel('Applicant').fill('Max Mustermann');
    await page.getByLabel('Amount').fill('2500');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByText(/The loan request is started\. Its id is/)).toBeVisible({ timeout: 30_000 });

    await expect(page.locator('tr, [role="row"]').filter({ hasText: 'Review loan request' })).toBeVisible({ timeout: 60_000 });
  } finally {
    cockpit.stopBlueprint('cockpit-header-extension-application');
  }
});

const post = async (request: import('@playwright/test').APIRequestContext, path: string, body: object): Promise<void> => {
  const answer = await request.post(bpmsApi + path, { data: body, headers: { Authorization: bpmsApiLogin } });
  if (!answer.ok()) throw new Error(`POST ${path} failed: ${answer.status()} ${await answer.text()}`);
};
