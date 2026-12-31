import { type BrowserContext, type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, clara, berta, rowsOf, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const loanTask = (id: string, extra: object = {}) =>
  task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'approveLoan', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module', ...extra });

// The cockpit answers for every tab of the context, because the task opens in a tab of its own.
const answerForAllTabs = async (context: BrowserContext, tasks: object[]) => {
  await answerTheCockpit(context, tasks);
  await serveTheModules(context, ['vue-module']);
  await context.route(/\/gui\/api\/v1\/usertask\/([^/?]+)(\?.*)?$/, (route) => {
    const found = tasks.find((one) => (one as { id: string }).id === new URL(route.request().url()).pathname.split('/').at(-1));
    return route.request().method() === 'GET' && found ? route.fulfill({ json: found }) : route.fallback();
  });
};

const openFromList = async (page: Page, title: string) => {
  const [opened] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('link', { name: title, exact: true }).click()]);
  await opened.waitForLoadState();
  return opened;
};

const backButton = (page: Page) => page.getByTestId('back-to-list');
// The tab closes while the click is still being finished, which Playwright reports as an error of the click.
const clickAndWaitForClose = (page: Page, button: Locator) =>
  Promise.all([page.waitForEvent('close'), button.click().catch((error) => { if (!page.isClosed()) throw error; })]);
const clickBackAndWaitForClose = (page: Page) => clickAndWaitForClose(page, backButton(page));

test('TF-007 a click on the title opens the task in a tab of its own, the list stays and keeps its name', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('t1', { assignee: berta })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const opened = await openFromList(page, 'Check t1');

  expect(await page.evaluate(() => window.name)).toBe('bc-list');
  expect(new URL(page.url()).pathname).toBe('/tasks');
  expect(new URL(opened.url()).pathname).toBe('/tasks/t1');
  expect(await opened.evaluate(() => window.opener !== null)).toBe(true);
  await expect(opened.locator('.v-toolbar')).toBeVisible();
  await expect(opened.getByTestId('menu-button')).toHaveCount(0);
  await expect(backButton(opened)).toBeVisible();
  // The list keeps its burger menu.
  await expect(page.getByTestId('menu-button')).toBeVisible();
});

test('TF-017 back to the list asks in a dialog of the cockpit only for the task of the user, and the user can stay', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('mine', { assignee: clara }), loanTask('theirs', { assignee: berta })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const mine = await openFromList(page, 'Check mine');
  let nativeDialogs = 0;
  mine.on('dialog', (dialog) => { nativeDialogs++; void dialog.dismiss(); });
  await backButton(mine).click();
  await expect(mine.getByTestId('leave-dialog')).toBeVisible();
  await mine.getByTestId('stay-button').click();
  await expect(mine.getByTestId('leave-dialog')).toBeHidden();
  expect(mine.isClosed()).toBe(false);
  expect(nativeDialogs).toBe(0);

  await backButton(mine).click();
  await clickAndWaitForClose(mine, mine.getByTestId('leave-button'));
  // The user is asked once: the cockpit removed its beforeunload handler before it left.
  expect(nativeDialogs).toBe(0);

  const theirs = await openFromList(page, 'Check theirs');
  await expect(backButton(theirs)).toBeVisible();
  await clickBackAndWaitForClose(theirs);
});

test('TF-017 closing the task tab warns with beforeunload only for the task of the user', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('mine', { assignee: clara }), loanTask('theirs', { assignee: berta })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const warned = async (opened: Page) => {
    await opened.locator('body').click();
    let type: string | undefined;
    opened.on('dialog', (dialog) => { type = dialog.type(); void dialog.dismiss(); });
    await opened.close({ runBeforeUnload: true });
    await new Promise((later) => setTimeout(later, 200));
    return type;
  };
  const mine = await openFromList(page, 'Check mine');
  await expect(backButton(mine)).toBeVisible();
  expect(await warned(mine)).toBe('beforeunload');
  const theirs = await openFromList(page, 'Check theirs');
  await expect(backButton(theirs)).toBeVisible();
  expect(await warned(theirs)).toBeUndefined();
});

test('TF-017 a task which ended or left the user after its tab was opened is left without a question and without a warning', async ({ page, context }) => {
  const changes = { completed: { endedAt: '2026-01-02T08:00:00Z', endReason: 'COMPLETED' }, 'given-away': { assignee: berta } };
  const tasks = Object.keys(changes).map((id) => loanTask(id, { assignee: clara }));
  await answerForAllTabs(context, tasks);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  for (const [id, change] of Object.entries(changes)) {
    let deliver: (body: string) => void = () => undefined;
    const delivered = new Promise<string>((resolve) => { deliver = resolve; });
    let connections = 0;
    await context.route('**/gui/api/v1/updates', async (route) => {
      if (connections++ === 0) await route.fulfill({ contentType: 'text/event-stream', body: await delivered });
    });
    const opened = await openFromList(page, `Check ${id}`);
    await expect(backButton(opened)).toBeVisible();
    await expect(opened.getByTestId('task-page').locator('[data-area] > *').first()).toBeAttached();
    let dialogs = 0;
    opened.on('dialog', (dialog) => { dialogs++; void dialog.accept(); });

    const readAgain = opened.waitForResponse((response) => new URL(response.url()).pathname.endsWith(`/usertask/${id}`));
    Object.assign(tasks.find((one) => one.id === id)!, change);
    deliver(`event: UserTask\ndata: ${JSON.stringify([{ event: { id, name: 'UserTask', type: 'UPDATE' }, source: 'UserTask', timestamp: 1, workflowModuleId: 'vue-module' }])}\n\n`);
    await readAgain;

    // A click in the page is what lets a browser show its own question at all.
    await opened.locator('body').click();
    await clickBackAndWaitForClose(opened);
    expect(dialogs, id).toBe(0);
  }
});

test('TF-018 back to the list focuses the list by its reference inside the click and closes the task tab', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('theirs', { assignee: berta })]);
  await page.addInitScript(() => {
    (window as unknown as { focused: number }).focused = 0;
    window.focus = () => { (window as unknown as { focused: number }).focused++; };
  });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const opened = await openFromList(page, 'Check theirs');
  await clickBackAndWaitForClose(opened);
  expect(await page.evaluate(() => (window as unknown as { focused: number }).focused)).toBe(1);
});

test('TF-018 without a reference the task tab asks the lists over the channel and brings the one which answers to the front', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('theirs', { assignee: berta })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const alone = await context.newPage();
  await alone.addInitScript(() => {
    const opened: unknown[][] = [];
    (window as unknown as { openedWindows: unknown[][] }).openedWindows = opened;
    window.open = (...args: unknown[]) => { opened.push(args); return null; };
    window.close = () => {};
  });
  await alone.goto('/tasks/theirs');
  await backButton(alone).click();
  await expect.poll(() => alone.evaluate(() => (window as unknown as { openedWindows: unknown[][] }).openedWindows)).toEqual([['', 'bc-list']]);
  // The tab stays open, so it says where the list is.
  await expect(alone.getByTestId('list-elsewhere-hint')).toBeVisible();
});

test('TF-018 without any list the task tab shows the list of all tasks itself and opens no tab', async ({ context }) => {
  await answerForAllTabs(context, [loanTask('theirs', { assignee: berta })]);
  const alone = await context.newPage();
  await alone.addInitScript(() => {
    const opened: unknown[][] = [];
    (window as unknown as { openedWindows: unknown[][] }).openedWindows = opened;
    window.open = (...args: unknown[]) => { opened.push(args); return null; };
  });
  await alone.goto('/tasks/theirs');
  await backButton(alone).click();

  await expect(alone).toHaveURL(/\/tasks$/);
  await expect(rowsOf(alone)).toHaveCount(1);
  expect(await alone.evaluate(() => (window as unknown as { openedWindows: unknown[][] }).openedWindows)).toEqual([]);
  expect(context.pages()).toHaveLength(1);
});

test('TF-024 the cockpit opens no tab by itself apart from the task tab', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('t1', { assignee: berta })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const opened: Page[] = [];
  context.on('page', (one) => opened.push(one));

  await page.getByTestId('list-toggle').getByRole('link', { name: /My tasks/ }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await page.getByRole('link', { name: 'Business Cockpit' }).click();
  await page.getByTestId('list-toggle').getByRole('link', { name: /All tasks/ }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  expect(opened).toEqual([]);

  const taskTab = await openFromList(page, 'Check t1');
  await expect(backButton(taskTab)).toBeVisible();
  await taskTab.getByRole('link', { name: 'Business Cockpit' }).click();
  expect(context.pages()).toHaveLength(2);
});

test('TF-045 a list page answers the question on the channel with its visibility, also after a reload, and no page sets another opener policy', async ({ page, context }) => {
  await answerForAllTabs(context, [loanTask('t1')]);
  const policies = new Set<string | undefined>();
  context.on('response', (response) => {
    if (response.request().resourceType() === 'document') void response.allHeaders().then((headers) => policies.add(headers['cross-origin-opener-policy']));
  });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const asker = await context.newPage();
  await asker.goto('/notifications');
  const ask = () => asker.evaluate(() => new Promise<unknown>((resolve) => {
    const channel = new BroadcastChannel('bc-cockpit');
    channel.onmessage = ({ data }) => { if (data?.type === 'list-pong' && data.id === 'q1') { channel.close(); resolve(data); } };
    channel.postMessage({ type: 'list-ping', id: 'q1' });
    setTimeout(() => { channel.close(); resolve(null); }, 1000);
  }));

  expect(await ask()).toEqual({ type: 'list-pong', id: 'q1', visible: true });
  await page.reload();
  await expect(rowsOf(page)).toHaveCount(1);
  expect(await ask()).toEqual({ type: 'list-pong', id: 'q1', visible: true });

  // A task page is no list, so it is quiet.
  await page.goto('/tasks/t1');
  await expect(page.getByTestId('task-page')).toBeVisible();
  await page.waitForTimeout(100);
  expect(await ask()).toBeNull();
  await asker.goto('/tasks/t1');
  expect(policies.size).toBe(1);
});

test('NAV-006 CUST-005 a completed or cancelled task of the user is left without a question and the header of a task has no list toggle', async ({ page, context }) => {
  await answerForAllTabs(context, [
    loanTask('done', { assignee: clara, endedAt: '2026-01-02T08:00:00Z', endReason: 'COMPLETED' }),
    loanTask('gone', { assignee: clara, endedAt: '2026-01-02T08:00:00Z', endReason: 'CANCELLED' }),
  ]);
  await page.goto('/tasks');

  for (const id of ['done', 'gone']) {
    const [opened] = await Promise.all([context.waitForEvent('page'), page.evaluate((path) => { window.open(path, '_blank'); }, `/tasks/${id}`)]);
    await opened.waitForLoadState();
    await expect(backButton(opened)).toBeVisible();
    await expect(opened.getByTestId('list-toggle')).toHaveCount(0);
    let nativeDialogs = 0;
    opened.on('dialog', (dialog) => { nativeDialogs++; void dialog.dismiss(); });
    await Promise.all([opened.waitForEvent('close'), backButton(opened).click().catch(() => undefined)]);
    expect(nativeDialogs).toBe(0);
  }
});
