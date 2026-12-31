import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowsOf, task } from './cockpitAnswers';

const order = task('t1', { title: { en: 'Check order 4711', de: 'Auftrag 4711 prüfen' } });
const taxiRide = { id: 'c1', createdAt: '2026-01-01T08:00:00Z', updatedAt: '2026-01-01T08:00:00Z', workflowModuleId: 'orders', bpmnProcessId: 'TaxiRide', title: { en: 'Ride 12', de: 'Fahrt 12' }, uiUri: '/form', uiUriType: 'ES_MODULES', workflowModuleUri: '/wm/orders' };

/** Answers one record when the test lets it. */
const answerOne = async (page: Page, path: RegExp, answer: { json?: object; status?: number }) => {
  let letItCome = () => {};
  const mayCome = new Promise<void>((resolve) => { letItCome = resolve; });
  await page.route(path, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await mayCome;
    await route.fulfill(answer);
  });
  return () => letItCome();
};

const switchTo = async (page: Page, language: string) => {
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: language }).click();
};

test('NAV-038 a list and every other screen show their name and the short title of the application, without a count, in the language of the user', async ({ page }) => {
  await answerTheCockpit(page, [order]);
  await page.route(/\/gui\/api\/v1\/workflow(\?.*)?$/, (route) => route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 0, totalPages: 0 }, workflows: [] } }));
  await page.route('**/gui/api/v1/current-user/usertask', (route) => route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 0, totalPages: 0 }, userTasks: [] } }));
  await page.route('**/gui/api/v1/notifications/**', (route) => route.fulfill({ json: [] }));
  for (const [path, title] of [['/tasks', 'All tasks'], ['/my-tasks', 'My tasks'], ['/workflows', 'Cases'], ['/notifications', 'Notifications']]) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} - Cockpit`);
  }
  await switchTo(page, 'Deutsch');
  await expect(page).toHaveTitle('Benachrichtigungen - Cockpit');
});

test('NAV-038 the start page shows the frame only, so its tab has the short title alone', async ({ page }) => {
  await answerTheCockpit(page, []);
  await page.goto('/');
  await expect(page).toHaveTitle('Cockpit');
});

test('NAV-038 a user task shows the word for a task until it has loaded, then its title', async ({ page }) => {
  await answerTheCockpit(page, [order]);
  const letTheTaskCome = await answerOne(page, /\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, { json: order });
  await page.goto('/tasks/t1');
  await expect(page).toHaveTitle('Task - Cockpit');
  letTheTaskCome();
  await expect(page).toHaveTitle('Check order 4711 - Cockpit');
});

test('NAV-038 the title of a case follows a switch of the language', async ({ page }) => {
  await answerTheCockpit(page, []);
  const letTheCaseCome = await answerOne(page, /\/gui\/api\/v1\/workflow\/c1(\?.*)?$/, { json: taxiRide });
  await page.goto('/workflows/c1');
  await expect(page).toHaveTitle('Case - Cockpit');
  letTheCaseCome();
  await expect(page).toHaveTitle('Ride 12 - Cockpit');
  await switchTo(page, 'Deutsch');
  await expect(page).toHaveTitle('Fahrt 12 - Cockpit');
});

test('NAV-038 the word stays when the task does not load', async ({ page }) => {
  await answerTheCockpit(page, []);
  const letTheAnswerCome = await answerOne(page, /\/gui\/api\/v1\/usertask\/gone(\?.*)?$/, { status: 404 });
  await page.goto('/tasks/gone');
  letTheAnswerCome();
  await expect(page.getByText('The task could not be loaded.')).toBeVisible();
  await expect(page).toHaveTitle('Task - Cockpit');
});

test('NAV-038 a title which a part has set is replaced on the next change of the screen', async ({ page }) => {
  await answerTheCockpit(page, [order]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await page.evaluate(() => { document.title = 'set by a part'; });
  await page.goto('/tasks#same-screen');
  await expect(page).toHaveTitle('All tasks - Cockpit');
});
