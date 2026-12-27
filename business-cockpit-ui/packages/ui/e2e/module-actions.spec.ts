import { type Page, type Request } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const headerPart = (page: Page) => page.getByTestId('header-parts').locator('> *').first();

const openTheCockpit = async (page: Page) => {
  await answerTheCockpit(page, []);
  await serveTheModules(page, ['react-module']);
  const modulesCalled: string[] = [];
  const calls: Request[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/wm/')) modulesCalled.push(pathname);
    if (pathname.startsWith('/gui/api/')) calls.push(request);
  });
  await page.goto('/tasks');
  await expect(headerPart(page)).toBeVisible();
  return { modulesCalled, calls };
};

// What a part does through the helper of the kit: one request, the answers on the same element.
const askFrom = (page: Page, action: string, args: object = {}, element: 'header' | 'dialog' = 'header') =>
  page.evaluate(([name, parameters, from]) => new Promise<unknown[]>((resolve) => {
    const target = from === 'dialog'
      ? document.querySelector('.dialog-place > *')!
      : document.querySelector('[data-testid="header-parts"] > *')!;
    const answers: unknown[] = [];
    target.addEventListener('bc-response', (event) => answers.push((event as CustomEvent).detail));
    target.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action: name, args: parameters } }));
    setTimeout(() => resolve(answers), 300);
  }), [action, args, element] as [string, object, string]);

test('EXT-055 the four claim and assign actions resolve once the server accepted the change', async ({ page }) => {
  const { calls } = await openTheCockpit(page);
  await page.route('**/gui/api/v1/usertask/t1/claim*', (route) => route.fulfill({ status: 200, json: {} }));
  await page.route('**/gui/api/v1/usertask/t1/assign*', (route) => route.fulfill({ status: 200, json: {} }));

  for (const [action, args] of [
    ['userTask.claim', { userTaskId: 't1' }],
    ['userTask.unclaim', { userTaskId: 't1' }],
    ['userTask.assign', { userTaskId: 't1', userId: 'berta.boss' }],
    ['userTask.unassign', { userTaskId: 't1', userId: 'berta.boss' }],
  ] as const) {
    expect(await askFrom(page, action, args), action).toEqual([{ requestId: 'r1', ok: true }]);
  }
  const queries = calls.filter((call) => call.method() === 'PATCH' && call.url().includes('/usertask/t1/'))
    .map((call) => Object.fromEntries(new URL(call.url()).searchParams));
  expect(queries).toEqual([{}, { unclaim: 'true' }, { userId: 'berta.boss' }, { userId: 'berta.boss', unassign: 'true' }]);

  await page.route('**/gui/api/v1/usertask/t2/claim*', (route) => route.fulfill({ status: 403, json: {} }));
  expect(await askFrom(page, 'userTask.claim', { userTaskId: 't2' })).toMatchObject([{ ok: false, error: { code: 'REFUSED', status: 403 } }]);
});

test('EXT-055 the actions to open and to navigate lead to the user task and to the case', async ({ page }) => {
  await openTheCockpit(page);
  await page.route('**/gui/api/v1/usertask/t1', (route) => route.fulfill({ json: { id: 't1', workflowId: 'w1' } }));

  expect(await askFrom(page, 'userTask.open', { userTaskId: 't1' })).toEqual([{ requestId: 'r1', ok: true }]);
  await expect(page).toHaveURL(/\/tasks\/t1$/);
  // The header of a task page shows no parts of modules, so the next request comes from a list again.
  await page.goBack();
  await expect(headerPart(page)).toBeVisible();
  expect(await askFrom(page, 'userTask.navigateToWorkflow', { userTaskId: 't1' })).toEqual([{ requestId: 'r1', ok: true }]);
  await expect(page).toHaveURL(/\/workflows\/w1$/);
  expect(await askFrom(page, 'workflow.navigateToWorkflow', { workflowId: 'w2' })).toEqual([{ requestId: 'r1', ok: true }]);
  await expect(page).toHaveURL(/\/workflows\/w2$/);
});

test('EXT-055 workflow.getUserTasks answers the user tasks of the case', async ({ page }) => {
  await openTheCockpit(page);
  let asked: unknown;
  await page.route('**/gui/api/v1/workflow/w1/usertasks*', (route) => {
    asked = { query: new URL(route.request().url()).search, body: route.request().postDataJSON() };
    return route.fulfill({ json: [{ id: 't1' }, { id: 't2' }] });
  });

  const answers = await askFrom(page, 'workflow.getUserTasks', { workflowId: 'w1', activeOnly: true, limitListAccordingToCurrentUsersPermissions: false });

  expect(answers).toEqual([{ requestId: 'r1', ok: true, result: [{ id: 't1' }, { id: 't2' }] }]);
  expect(asked).toEqual({ query: '?llatcup=false', body: { mode: 'OpenTasksWithFollowUp' } });
});

test('EXT-055 EXT-054 the page actions are answered, and a sendTo to an area without a web component gets NO_TARGET', async ({ page }) => {
  await openTheCockpit(page);

  expect(await askFrom(page, 'page.sendTo', { target: 'information', message: 'hi' })).toMatchObject([{ ok: false, error: { code: 'NO_TARGET' } }]);
  const [subscribed] = await askFrom(page, 'page.subscribe') as { ok: boolean; result: { subscriptionId: string } }[];
  expect(subscribed.ok).toBe(true);
  expect(await askFrom(page, 'page.unsubscribe', { subscriptionId: subscribed.result.subscriptionId })).toEqual([{ requestId: 'r1', ok: true }]);
});

test('EXT-054 a request which does not get through is answered with FAILED', async ({ page }) => {
  await openTheCockpit(page);
  await page.route('**/gui/api/v1/usertask/t3/claim*', (route) => route.abort('connectionrefused'));

  expect(await askFrom(page, 'userTask.claim', { userTaskId: 't3' })).toMatchObject([{ ok: false, error: { code: 'FAILED' } }]);
});

test('EXT-055 cockpit.showNotification shows a toast with the text, a sticky one stays until it is clicked away', async ({ page }) => {
  await openTheCockpit(page);

  await askFrom(page, 'cockpit.showNotification', { level: 'success', text: 'Saved' });
  await askFrom(page, 'cockpit.showNotification', { level: 'error', text: 'Broken', sticky: true });

  await expect(page.getByTestId('toast-success')).toContainText('Saved');
  await expect(page.getByTestId('toast-error')).toContainText('Broken');
  await expect(page.getByTestId('toast-success')).toBeHidden({ timeout: 8000 });
  await expect(page.getByTestId('toast-error')).toBeVisible();
  await page.getByTestId('toast-text-error').click();
  await expect(page.getByTestId('toast-error')).toBeHidden();
});

test('EXT-055 EXT-056 cockpit.openDialog shows the web component with its properties and resolves with what closeDialog hands over', async ({ page }) => {
  await openTheCockpit(page);
  await headerPart(page).locator('button').click();

  const dialog = page.locator('.dialog-place > *');
  await expect(dialog).toBeVisible();
  const properties = await dialog.evaluate((element) => {
    const { workflowModule, language, currentUser, data, userTask, workflow, area } = element as unknown as Record<string, unknown>;
    return { workflowModule, language, currentUser, data, userTask, workflow, area };
  });
  expect(properties).toMatchObject({ workflowModule: { id: 'react-module' }, language: 'en', currentUser: { id: 'clara.clerk' } });
  expect(properties.userTask).toBeUndefined();
  expect(properties.workflow).toBeUndefined();
  expect(properties.area).toBeUndefined();

  const answers = await askFrom(page, 'cockpit.closeDialog', { result: 'done' }, 'dialog');
  expect(answers).toEqual([{ requestId: 'r1', ok: true }]);
  await expect(dialog).toHaveCount(0);
});

test('EXT-056 a part outside the pages of a user task and a case gets workflowModule, language and currentUser', async ({ page }) => {
  await openTheCockpit(page);

  const properties = await headerPart(page).evaluate((element) => {
    const { workflowModule, language, currentUser, userTask, workflow, area, data } = element as unknown as Record<string, unknown>;
    return { workflowModule, language, currentUser, userTask, workflow, area, data };
  });

  expect(properties).toEqual({ workflowModule: { id: 'react-module' }, language: 'en', currentUser: expect.objectContaining({ id: 'clara.clerk' }), userTask: undefined, workflow: undefined, area: undefined, data: undefined });
});

test('EXT-057 the user interface calls no workflow module itself, it only loads the parts below /wm/', async ({ page }) => {
  const { modulesCalled, calls } = await openTheCockpit(page);
  await page.route('**/gui/api/v1/usertask/t1/claim*', (route) => route.fulfill({ status: 200, json: {} }));
  await askFrom(page, 'userTask.claim', { userTaskId: 't1' });

  // Nothing but files: no POST, PUT or DELETE below /wm/, and no call of the GUI API completes or starts anything.
  expect(modulesCalled.length).toBeGreaterThan(0);
  expect(modulesCalled.every((path) => /\.(js|json)$/.test(path))).toBe(true);
  const writes = calls.filter((call) => call.method() !== 'GET').map((call) => new URL(call.url()).pathname.replace('/gui/api/v1', ''));
  expect(writes.filter((path) => /complete|start/i.test(path))).toEqual([]);
});
