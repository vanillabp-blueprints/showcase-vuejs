import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, clara, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';
import { names } from '../../../e2e/modules/vue-module/src/names.js';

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

  const heightOfTheHeader = async () => (await header(page).boundingBox())!.height;
  const onTheTask = await heightOfTheHeader();
  await page.goto('/tasks');
  await expect(page.getByTestId('list-toggle')).toBeVisible();
  expect(onTheTask).toBe(await heightOfTheHeader());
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

const reviewTask = (id: string, extra: object = {}) =>
  loanTask(id, { taskDefinition: 'review', title: { en: `Review ${id}` }, assignee: clara, ...extra });

const area = (page: Page, name: string) => page.locator(`[data-area="${name}"]`);

test('TF-008 long content scrolls in its own area, the application header stays and the frame never breaks', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(area(page, 'body').getByText('Line 1', { exact: true })).toBeVisible();

  const body = area(page, 'body');
  const sizes = await body.evaluate((element) => ({ content: element.scrollHeight, shown: element.clientHeight }));
  expect(sizes.content).toBeGreaterThan(sizes.shown);
  await body.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  expect(await body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  // Nothing but the area scrolls: the document keeps its size and the header stays at the top.
  const frame = await page.evaluate(() => ({ scrolled: document.documentElement.scrollHeight - window.innerHeight, wide: document.documentElement.scrollWidth - window.innerWidth }));
  expect(frame.scrolled).toBeLessThanOrEqual(0);
  expect(frame.wide).toBeLessThanOrEqual(0);
  expect(await header(page).boundingBox()).toMatchObject({ y: 0 });
  await expect(actionsOf(page)).toBeVisible();
  // The areas next to the body keep their place while the body scrolls.
  await expect(area(page, 'information').getByText('Area: information')).toBeVisible();
});

test('TF-016 EXT-056 a message sent with sendTo reaches receiveMessage of the named area, and every area gets the properties of a user task area', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  const information = area(page, 'information');
  await expect(information.getByText('Area: information')).toBeVisible();
  await expect(information.getByText('Task: t1')).toBeVisible();
  await expect(information.getByText('Language: en')).toBeVisible();
  await expect(information.getByText('User: clara.clerk')).toBeVisible();
  await expect(area(page, 'actions').getByText('Area: actions')).toBeVisible();
  await expect(area(page, 'body').getByText('Area: body')).toBeVisible();

  await information.getByRole('button', { name: 'Listen' }).click();
  await expect(information.getByText('Listening', { exact: true })).toBeVisible();
  await area(page, 'body').getByRole('button', { name: 'Send hello' }).click();
  await expect(information.getByText('body: hello', { exact: true })).toHaveCount(1);
  await area(page, 'actions').getByRole('button', { name: 'Send to information' }).click();
  await expect(information.getByText('actions: from actions', { exact: true })).toHaveCount(1);
  await expect(information.getByText('body: hello', { exact: true })).toHaveCount(1);
});

test('EXT-024 page.subscribe answers with a subscriptionId, and after page.unsubscribe the host delivers nothing more to it', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  const send = area(page, 'body').getByRole('button', { name: 'Send hello' });
  await expect(send).toBeVisible();

  // The requests of the part, made on its element like the helper of the kit does.
  const ask = (action: string, args: object = {}) => page.evaluate(([name, parameters]) => new Promise<{ ok: boolean; result?: { subscriptionId: string } }>((resolve) => {
    const target = document.querySelector('[data-area="information"]')!.firstElementChild ?? document.querySelector('[data-area="information"]')!;
    const listener = (event: Event) => { target.removeEventListener('bc-response', listener); resolve((event as CustomEvent).detail); };
    target.addEventListener('bc-response', listener);
    target.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r', action: name, args: parameters } }));
  }), [action, args] as [string, object]);
  const received = () => page.evaluate(() => (window as unknown as { received: unknown[] }).received.length);
  await page.evaluate(() => {
    const target = document.querySelector('[data-area="information"]')!.firstElementChild ?? document.querySelector('[data-area="information"]')!;
    (window as unknown as { received: unknown[] }).received = [];
    target.addEventListener('bc-message', (event) => (window as unknown as { received: unknown[] }).received.push((event as CustomEvent).detail));
  });

  const subscribed = await ask('page.subscribe');
  expect(subscribed.result?.subscriptionId).toBeTruthy();
  await send.click();
  await expect.poll(received).toBe(1);

  expect(await ask('page.unsubscribe', { subscriptionId: subscribed.result!.subscriptionId })).toMatchObject({ ok: true });
  await send.click();
  await page.waitForTimeout(300);
  expect(await received()).toBe(1);
});

test('TF-022 a message sent before the area subscribed arrives once it subscribes, none arrives after unsubscribe, kept ones are dropped when the page is left', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  const information = area(page, 'information');
  const send = area(page, 'body').getByRole('button', { name: 'Send hello' });
  await expect(send).toBeVisible();

  await send.click();
  await expect(information.getByText('Messages: 0')).toBeVisible();
  await information.getByRole('button', { name: 'Listen' }).click();
  await expect(information.getByText('body: hello', { exact: true })).toHaveCount(1);
  await expect(information.getByText('Messages: 1')).toBeVisible();

  await information.getByRole('button', { name: 'Stop listening' }).click();
  await expect(information.getByText('Listening', { exact: true })).toHaveCount(0);
  await send.click();
  await send.click();
  await page.waitForTimeout(300);
  await expect(information.getByText('Messages: 1')).toBeVisible();
  await information.getByRole('button', { name: 'Listen' }).click();
  // The messages sent after unsubscribe are kept like any message before a subscription; none came while it was off.
  await expect(information.getByText('Messages: 3')).toBeVisible();

  await information.getByRole('button', { name: 'Stop listening' }).click();
  await send.click();
  // The header of a task page has no toggle of the lists (CUST-005), so the back button is the way out. The user is the
  // assignee, so the cockpit asks first. No list is open elsewhere, so this tab shows the list itself.
  await page.getByTestId('back-to-list').click();
  await page.getByTestId('leave-button').click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goBack();
  await expect(information.getByText('Area: information')).toBeVisible();
  await information.getByRole('button', { name: 'Listen' }).click();
  await expect(information.getByText('Listening', { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(information.getByText('Messages: 0')).toBeVisible();
});

const externalRows = [
  task('https', { workflowModuleId: 'vue-module', uiUriType: 'EXTERNAL', uiUri: 'https://portal.test/orders/1', title: { en: 'Secure page' } }),
  task('http', { workflowModuleId: 'vue-module', uiUriType: 'EXTERNAL', uiUri: 'http://portal.test/orders/2', title: { en: 'Plain page' } }),
  task('own', { workflowModuleId: 'vue-module', uiUriType: 'EXTERNAL', uiUri: '/pages/order.html?x=1', title: { en: 'Own page' } }),
];

test('TF-019 a task of the type EXTERNAL opens its address in a tab of its own and the list stays intact', async ({ page, context }) => {
  await context.route('https://portal.test/**', (route) => route.fulfill({ body: '<title>Portal</title>', contentType: 'text/html' }));
  await answerTasks(page, [...externalRows, loanTask('inside')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(4);

  const [opened] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Secure page' }).click()]);
  await opened.waitForLoadState();
  expect(opened.url()).toBe('https://portal.test/orders/1');
  expect(page.url()).toMatch(/\/tasks$/);
  await expect(rowsOf(page)).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Secure page' })).toHaveAttribute('target', '_blank');
});

test('TF-020 the address of a task is its uiUri when it is a whole address and the path of the module otherwise, whatever its type', async ({ page }) => {
  await answerTasks(page, [...externalRows]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Secure page' })).toHaveAttribute('href', 'https://portal.test/orders/1');
  await expect(page.getByRole('link', { name: 'Plain page' })).toHaveAttribute('href', 'http://portal.test/orders/2');
  await expect(page.getByRole('link', { name: 'Own page' })).toHaveAttribute('href', '/wm/vue-module/pages/order.html?x=1');

  const addresses = await page.evaluate(async () => {
    const { addressOfTask } = await import(/* @vite-ignore */ '/src/taskAddress.ts');
    const of = (uiUriType: string, uiUri: string) => addressOfTask({ workflowModuleId: 'vue-module', uiUriType, uiUri });
    return [of('ES_MODULES', '/bc-manifest.json'), of('ES_MODULES', 'https://elsewhere.test/m.json'), of('OTHER', 'form'), of('EXTERNAL', '/a/b')];
  });
  expect(addresses).toEqual(['/wm/vue-module/bc-manifest.json', 'https://elsewhere.test/m.json', '/wm/vue-module/form', '/wm/vue-module/a/b']);
});

test('TF-023 the note of an open task is an input field in the header, visible at once and not behind a button', async ({ page }) => {
  await answerTasks(page, [loanTask('t1', { note: 'Remember the phone call' })]);
  await page.goto('/tasks/t1');
  const note = actionsOf(page).getByRole('textbox', { name: 'Note' });
  await expect(note).toBeVisible();
  await expect(note).toHaveValue('Remember the phone call');
  await expect(actionsOf(page).getByRole('button', { name: 'Note' })).toHaveCount(0);
});

const loadingSign = (page: Page) => page.getByTestId('loading-sign');
const partNote = (page: Page) => page.getByTestId('part-note');
const taskRequest = /\/gui\/api\/v1\/usertask\/t1(\?.*)?$/;
const dataEntry = '**/wm/vue-module/entries/UserTaskForm-*.js*';
const loanEntry = '**/wm/vue-module/entries/ApproveLoanForm-*.js*';
const reviewEntry = '**/wm/vue-module/entries/ReviewForm-*.js*';

const slowly = (page: Page, pattern: string | RegExp, milliseconds: number) =>
  page.route(pattern, async (route) => {
    await new Promise((done) => setTimeout(done, milliseconds));
    await route.fallback();
  });

const failOnce = async (page: Page, pattern: string | RegExp) => {
  let failed = false;
  await page.route(pattern, (route) => (failed ? route.fallback() : ((failed = true), route.abort())));
};

test('TF-025 opening a task shows a loading state of its own while the task loads, while the data entry loads and while the visual entry loads', async ({ page }) => {
  await answerTasks(page, [loanTask('t1')]);
  for (const slow of [taskRequest, dataEntry, loanEntry]) await slowly(page, slow, 900);
  // A step may be over before a poll looks, so the page writes down every step its loading sign shows.
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { stepsSeen: seen });
    new MutationObserver(() => {
      const step = document.querySelector('[data-testid="loading-sign"]')?.getAttribute('data-step');
      if (step && seen.at(-1) !== step) seen.push(step);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto('/tasks/t1');

  await expect(page.getByText('Amount: 500')).toBeVisible();
  await expect(loadingSign(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { stepsSeen: string[] }).stepsSeen)).toEqual(['task', 'ask', 'draw']);
});

test('TF-026 a task which does not load shows a note with a retry button, and the retry shows the form', async ({ page }) => {
  await answerTasks(page, [loanTask('t1')]);
  await failOnce(page, taskRequest);
  await page.goto('/tasks/t1');
  await expect(partNote(page)).toContainText('The task could not be loaded');
  await page.getByTestId('part-retry').click();
  await expect(page.getByText('Amount: 500')).toBeVisible();
  await expect(partNote(page)).toHaveCount(0);
});

test('TF-026 a task the module has no form for shows a note of its own and no retry button', async ({ page }) => {
  await answerTasks(page, [loanTask('t1', { taskDefinition: 'unknownTask' })]);
  await page.goto('/tasks/t1');
  await expect(page.getByTestId('no-form')).toHaveText('The module has no form for this task.');
  await expect(page.getByTestId('part-retry')).toHaveCount(0);
  await expect(partNote(page)).toHaveCount(0);
});

for (const [what, pattern] of [['the data entry', dataEntry], ['the visual entry', loanEntry]] as const) {
  test(`TF-026 ${what} which fails to load shows a note with a retry button, and the retry shows the form`, async ({ page }) => {
    await answerTasks(page, [loanTask('t1')]);
    await failOnce(page, pattern);
    await page.goto('/tasks/t1');
    await expect(partNote(page)).toContainText('vue-module');
    await page.getByTestId('part-retry').click();
    await expect(page.getByText('Amount: 500')).toBeVisible();
    await expect(partNote(page)).toHaveCount(0);
  });
}

test('TF-026 a web component not defined in time shows a note naming module, entry and web component', async ({ page, expectConsoleError }) => {
  expectConsoleError(/ApproveLoanForm does not define the web component .* within 10 seconds/);
  test.setTimeout(40_000);
  await answerTasks(page, [loanTask('t1')]);
  await page.route(loanEntry, (route) => route.fulfill({ body: 'export {};', contentType: 'text/javascript' }));
  await page.goto('/tasks/t1');
  await expect(partNote(page)).toBeVisible({ timeout: 20_000 });
  for (const part of ['vue-module', 'ApproveLoanForm', 'vue-module-', '-page']) await expect(partNote(page)).toContainText(part);
});

test('TF-027 a string as element gives that one web component the whole area, an object gives each web component its area, and the visual entry is loaded', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await answerTasks(page, [loanTask('t1'), reviewTask('t2')]);

  await page.goto('/tasks/t1');
  await expect(area(page, 'all').getByText('Amount: 500')).toBeVisible();
  await expect(area(page, 'body')).toBeEmpty();
  await expect(page.locator('.column')).toBeHidden();
  expect(asked.some((path) => /ApproveLoanForm-/.test(path))).toBe(true);

  await page.goto('/tasks/t2');
  await expect(area(page, 'body').getByText('Area: body')).toBeVisible();
  await expect(area(page, 'information').getByText('Area: information')).toBeVisible();
  await expect(area(page, 'all')).toBeEmpty();
  expect(asked.some((path) => /ReviewForm-/.test(path))).toBe(true);
});

const answerFormWith = (page: Page, elements: Record<string, string>) =>
  page.route(dataEntry, (route) =>
    route.fulfill({ body: `export const userTaskForm = () => ({ entry: 'ReviewForm', element: ${JSON.stringify(elements)} });`, contentType: 'text/javascript' }));

const reviewElementOf = (part: string) => names.userTask('LoanApproval', 'review', part);

test('TF-029 the web component of all is drawn when the object names no area of the page, and never together with areas', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await answerFormWith(page, { all: reviewElementOf('body'), somewhere: reviewElementOf('actions') });
  await page.goto('/tasks/t1');
  await expect(area(page, 'all').getByText('Area: all')).toBeVisible();
  await expect(page.getByText('Area: actions')).toHaveCount(0);
  await expect(area(page, 'body')).toBeEmpty();
});

test('TF-029 the areas the page knows are drawn and all is not drawn next to them', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await answerFormWith(page, { all: reviewElementOf('actions'), body: reviewElementOf('body') });
  await page.goto('/tasks/t1');
  await expect(area(page, 'body').getByText('Area: body')).toBeVisible();
  await expect(area(page, 'all')).toBeEmpty();
  await expect(page.getByText('Area: actions')).toHaveCount(0);
});

test('TF-039 a second task of the same kind and the same task again load no entry and no manifest a second time', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await answerTasks(page, [loanTask('t1'), loanTask('t2')]);
  const loaded = (pattern: RegExp) => asked.filter((path) => pattern.test(path)).length;
  const goTo = (path: string) =>
    page.evaluate(async (target) => (await import(/* @vite-ignore */ '/src/router.ts')).router.push(target), path);

  await page.goto('/tasks/t1');
  await expect(page.getByText('Amount: 500')).toBeVisible();
  const once = () => {
    expect(loaded(/bc-manifest\.json/)).toBe(1);
    expect(loaded(/UserTaskForm-/)).toBe(1);
    expect(loaded(/ApproveLoanForm-/)).toBe(1);
  };
  once();

  for (const path of ['/tasks/t2', '/tasks', '/tasks/t1']) {
    await goTo(path);
    if (path !== '/tasks') await expect(page.getByText('Amount: 500')).toBeVisible();
  }
  once();
});

test('TF-040 the header of an open task shows neither the task title nor what the modules show in the area information', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1', { title: { en: 'Review the contract' } })]);
  await page.goto('/tasks/t1');
  await expect(area(page, 'information').getByText('Area: information')).toBeVisible();
  await expect(actionsOf(page)).toBeVisible();
  await expect(header(page)).not.toContainText('Review the contract');
  await expect(header(page)).not.toContainText('Area: information');
  await expect(header(page)).not.toContainText('Task: t1');
});

test('TF-041 information scrolls on its own when it is too small and actions stays at the bottom of the visible height next to a long body', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 330 });
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(area(page, 'body').getByText('Line 1', { exact: true })).toBeVisible();

  const information = area(page, 'information');
  const sizes = await information.evaluate((element) => ({ content: element.scrollHeight, shown: element.clientHeight }));
  expect(sizes.content).toBeGreaterThan(sizes.shown);
  await information.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  expect(await information.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  const actions = area(page, 'actions');
  const bottomOf = async () => {
    const box = (await actions.boundingBox())!;
    return box.y + box.height;
  };
  await expect(actions.getByRole('button', { name: 'Send to information' })).toBeInViewport({ ratio: 1 });
  const before = await bottomOf();
  await area(page, 'body').evaluate((element) => element.scrollTo(0, element.scrollHeight));
  expect(await bottomOf()).toBe(before);
  expect(before).toBeLessThanOrEqual(330);
  expect(await actions.evaluate((element) => element.scrollTop)).toBe(0);
});

test('TF-042 the header of an open task looks as the state of the task says, and nothing in it is struck through', async ({ page }) => {
  const ended = '2026-01-02T09:00:00Z';
  await answerTasks(page, [
    reviewTask('active', { read: ended }),
    reviewTask('completed', { read: ended, endedAt: ended, endReason: 'COMPLETED' }),
    reviewTask('cancelled', { read: ended, endedAt: ended, endReason: 'CANCELLED' }),
    reviewTask('suspended', { read: ended, suspendedAt: ended }),
    reviewTask('cancelledSuspended', { read: ended, endedAt: ended, endReason: 'CANCELLED', suspendedAt: ended }),
  ]);

  const look = (id: string) => header(page).evaluate((bar) => {
    const all = [bar, ...bar.querySelectorAll('*')].map((element) => getComputedStyle(element));
    return {
      grey: getComputedStyle(bar).backgroundColor !== 'rgb(255, 255, 255)',
      lighter: Number(getComputedStyle(bar).opacity) < 1,
      struck: all.some((style) => style.textDecorationLine.includes('line-through')),
    };
  }).then(async (found) => ({ ...found, id }));
  const lookOf = async (id: string) => {
    await page.goto(`/tasks/${id}`);
    await expect(area(page, 'body').getByText('Line 1', { exact: true })).toBeVisible();
    const { grey, lighter, struck } = await look(id);
    return { grey, lighter, struck };
  };

  expect(await lookOf('active')).toEqual({ grey: false, lighter: false, struck: false });
  expect(await lookOf('completed')).toEqual({ grey: true, lighter: false, struck: false });
  expect(await lookOf('cancelled')).toEqual({ grey: true, lighter: false, struck: false });
  expect(await lookOf('suspended')).toEqual({ grey: false, lighter: true, struck: false });
  expect(await lookOf('cancelledSuspended')).toEqual({ grey: true, lighter: false, struck: false });
});
