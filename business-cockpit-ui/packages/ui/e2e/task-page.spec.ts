import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, berta, clara, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const loanTask = (id: string, extra: object = {}) =>
  task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'approveLoan', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module', ...extra });

type Held = { id: string; read?: string; assignee?: object; endedAt?: string };

// The server of a test holds the tasks: reading one with `markAsRead` marks it, a claim sets the assignee.
const answerTasks = async (page: Page, tasks: Held[]) => {
  const { changes } = await answerTheCockpit(page, tasks);
  await serveTheModules(page, ['vue-module']);
  const readOne = /\/gui\/api\/v1\/usertask\/([^/?]+)(\?.*)?$/;
  const reads: string[] = [];
  await page.route(readOne, (route) => {
    const request = route.request();
    const found = tasks.find(({ id }) => id === new URL(request.url()).pathname.split('/').at(-1));
    if (request.method() === 'GET') {
      reads.push(request.url());
      if (found && new URL(request.url()).searchParams.get('markAsRead') === 'true') found.read = '2026-01-02T00:00:00Z';
      return found ? route.fulfill({ json: found }) : route.fulfill({ status: 404, json: {} });
    }
    return route.fallback();
  });
  await page.route(/\/usertask\/([^/]+)\/(claim|mark-as-read)/, (route) => {
    const [, id, what] = new URL(route.request().url()).pathname.match(/\/usertask\/([^/]+)\/(claim|mark-as-read)/)!;
    const found = tasks.find((one) => one.id === id)!;
    const query = new URL(route.request().url()).searchParams;
    if (what === 'claim') found.assignee = query.get('unclaim') ? undefined : clara;
    else found.read = query.get('unread') ? undefined : '2026-01-02T00:00:00Z';
    return route.fallback();
  });
  return { changes, reads };
};

const header = (page: Page) => page.locator('.v-toolbar');
const actionsOf = (page: Page) => page.getByTestId('task-header-actions');

test('TF-001 opening a task loads it, marks it as read and shows the web component the module names', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  const { reads } = await answerTasks(page, [loanTask('t1')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  // The list loads nothing of the form in advance.
  expect(asked.filter((path) => path.includes('user-task-form') || path.includes('approve-loan-form'))).toEqual([]);
  expect(reads).toEqual([]);

  await page.goto('/tasks/t1');
  await expect(page.getByText('Amount: 500')).toBeVisible();
  expect(reads).toEqual([expect.stringContaining('markAsRead=true')]);
});

test('TL-022 a closed task opens like an open one, the module draws its page', async ({ page }) => {
  await answerTasks(page, [loanTask('done', { endedAt: '2026-01-01T09:00:00Z', endReason: 'COMPLETED' })]);
  await page.goto('/tasks/done');
  await expect(page.getByText('Amount: 500')).toBeVisible();
  await expect(actionsOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeDisabled();
});

test('TF-004 the task actions sit in the application header, in the same place for every task kind, and the page has no header or footer of its own', async ({ page }) => {
  await answerTasks(page, [loanTask('t1'), task('other', { workflowModuleId: 'unknown-module', workflowModuleUri: '/wm/unknown-module' })]);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Amount: 500')).toBeVisible();
  await expect(header(page).getByTestId('task-header-actions')).toBeVisible();
  await expect(page.locator('main header, main footer')).toHaveCount(0);
  const claim = header(page).getByRole('button', { name: 'Claim', exact: true });
  const place = await claim.boundingBox();

  await page.goto('/tasks/other');
  await expect(header(page).getByRole('button', { name: 'Claim', exact: true })).toBeVisible();
  await expect(page.getByText('Amount: 500')).toHaveCount(0);
  expect(await header(page).getByRole('button', { name: 'Claim', exact: true }).boundingBox()).toEqual(place);
});

test('TF-005 the header shows the information of the interview, which is none: nothing of the task but its actions', async ({ page }) => {
  await answerTasks(page, [loanTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(actionsOf(page)).toBeVisible();
  await expect(header(page)).not.toContainText('Check t1');
  await expect(header(page)).not.toContainText('B-t1');
  await expect(header(page)).not.toContainText('Order');
});

test('TF-006 the header offers claim and give back, propose, follow-up, note and mark as unread, and claiming a task of a colleague asks first', async ({ page }) => {
  const { changes } = await answerTasks(page, [loanTask('free'), loanTask('held', { assignee: berta })]);
  await page.goto('/tasks/free');
  const actions = actionsOf(page);
  for (const name of ['Claim', 'Propose', 'Follow-up', 'Mark as unread']) await expect(actions.getByRole('button', { name, exact: true })).toBeEnabled();
  await expect(actions.getByRole('textbox', { name: 'Note' })).toBeVisible();

  await actions.getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(actions.getByRole('button', { name: 'Give back', exact: true })).toBeVisible();
  expect(changes).toEqual([expect.objectContaining({ path: '/usertask/free/claim' })]);
  await actions.getByRole('button', { name: 'Give back', exact: true }).click();
  await expect(actions.getByRole('button', { name: 'Claim', exact: true })).toBeVisible();
  expect(changes[1]).toMatchObject({ path: '/usertask/free/claim', query: { unclaim: 'true' } });

  await actions.getByRole('button', { name: 'Mark as unread', exact: true }).click();
  await expect.poll(() => changes.length).toBe(3);
  expect(changes[2]).toMatchObject({ path: '/usertask/free/mark-as-read', query: { unread: 'true' } });

  await actions.getByRole('textbox', { name: 'Note' }).fill('Call back');
  await actions.getByRole('textbox', { name: 'Note' }).press('Enter');
  await expect.poll(() => changes.length).toBe(4);
  expect(changes[3]).toMatchObject({ path: '/usertask/free/note', body: { text: 'Call back' } });

  await page.goto('/tasks/held');
  await actionsOf(page).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByText('Another user holds the task. Claim it anyway?')).toBeVisible();
  expect(changes).toHaveLength(4);
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(actionsOf(page).getByRole('button', { name: 'Give back', exact: true })).toBeVisible();
  expect(changes[4]).toMatchObject({ path: '/usertask/held/claim' });
});

test('ACT-019 opening, claiming and marking in the task tab show in the list of another tab at once, through the channel bc-cockpit', async ({ context }) => {
  const tasks: Held[] = [loanTask('t1')];
  const list = await context.newPage();
  await answerTasks(list, tasks);
  await list.goto('/tasks');
  await expect(rowsOf(list)).toHaveCount(1);
  await expect(rowOfTask(list, 't1')).toHaveClass(/unread/);

  const tab = await context.newPage();
  await answerTasks(tab, tasks);
  await tab.goto('/tasks/t1');
  await expect(tab.getByText('Amount: 500')).toBeVisible();
  await expect(rowOfTask(list, 't1')).not.toHaveClass(/unread/);

  await actionsOf(tab).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(rowOfTask(list, 't1').getByTestId('assignee-name')).toHaveText('C. Clerk');
  await actionsOf(tab).getByRole('button', { name: 'Mark as unread', exact: true }).click();
  await expect(rowOfTask(list, 't1')).toHaveClass(/unread/);
});
