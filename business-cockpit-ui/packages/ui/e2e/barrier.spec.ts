import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, clara, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const reviewTask = (id: string, extra: object = {}) =>
  task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'review', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module', title: { en: `Review ${id}` }, ...extra });

const suspendedAt = '2026-01-02T08:00:00Z';

type Held = { id: string; assignee?: object; suspendedAt?: string; endedAt?: string };

// The update stream of a test stays silent until the test delivers an update of one task.
const answerTheStream = async (page: Page) => {
  let release: (events: string) => void = () => undefined;
  const opened = new Promise<string>((resolve) => { release = resolve; });
  let connections = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    connections += 1;
    if (connections > 1) return;
    await route.fulfill({ contentType: 'text/event-stream', body: await opened });
  });
  return (id: string) => release(`event: UserTask\ndata: ${JSON.stringify([{ event: { id, name: 'UserTask', type: 'UPDATE' }, source: 'UserTask', timestamp: 1, workflowModuleId: 'm' }])}\n\n`);
};

// The server of a test holds the tasks and answers a read with the task as it is now.
const answerTasks = async (page: Page, tasks: Held[]) => {
  await answerTheCockpit(page, tasks);
  await serveTheModules(page, ['vue-module']);
  await page.route(/\/gui\/api\/v1\/usertask\/([^/?]+)(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const found = tasks.find(({ id }) => id === new URL(route.request().url()).pathname.split('/').at(-1));
    return route.fulfill({ json: found });
  });
};

const area = (page: Page, name: string) => page.locator(`[data-area="${name}"]`);
const barrierOf = (page: Page, name: string) => area(page, name).getByTestId('barrier');
const hostsOf = (page: Page) => page.locator('[data-area] > :not([data-testid="barrier"])');
const actionsOf = (page: Page) => page.getByTestId('task-header-actions');

const isInert = (host: Locator) => host.evaluate((element) => (element as HTMLElement).inert);

test('TF-035 an unclaimed task has a barrier over every area and its web components are inert, so no click and no Tab reaches the form', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(area(page, 'body').getByText('Area: body')).toBeVisible();
  for (const name of ['body', 'information', 'actions']) await expect(barrierOf(page, name)).toBeVisible();
  for (const host of await hostsOf(page).all()) expect(await isInert(host)).toBe(true);

  // A click on the button does not reach it, the Tab key does not focus it.
  await area(page, 'body').getByRole('button', { name: 'Send hello' }).click({ force: true });
  await expect(area(page, 'information').getByText('Messages: 0')).toBeVisible();
  await area(page, 'information').getByRole('button', { name: 'Listen' }).click({ force: true });
  await expect(area(page, 'information').getByText('Listening', { exact: true })).toHaveCount(0);
  for (let times = 0; times < 4; times++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-area]'))).toBeNull();
});

test('TF-035 the page of an ended task has no barrier, claimed or not', async ({ page }) => {
  await answerTasks(page, [reviewTask('done', { endedAt: '2026-01-01T09:00:00Z', endReason: 'COMPLETED' }), reviewTask('doneSuspended', { endedAt: '2026-01-01T09:00:00Z', suspendedAt })]);
  for (const id of ['done', 'doneSuspended']) {
    await page.goto(`/tasks/${id}`);
    await expect(area(page, 'body').getByText('Area: body')).toBeVisible();
    await expect(page.getByTestId('barrier')).toHaveCount(0);
    for (const host of await hostsOf(page).all()) expect(await isInert(host)).toBe(false);
  }
});

test('TF-030 under the barrier the content stays readable and each area scrolls with the mouse wheel', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  const body = area(page, 'body');
  await expect(body.getByText('Line 1', { exact: true })).toBeVisible();
  await expect(barrierOf(page, 'body')).toBeVisible();

  const opacity = await barrierOf(page, 'body').evaluate((element) => {
    const color = getComputedStyle(element).backgroundColor;
    // rgba(r, g, b, a) or color(srgb r g b / a)
    return Number(color.match(/\/\s*([\d.]+)/)?.[1] ?? color.match(/,\s*([\d.]+)\)$/)?.[1] ?? 1);
  });
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
  const sizes = await body.evaluate((element) => ({ layer: element.querySelector('[data-testid="barrier"]')!.getBoundingClientRect().height, content: element.scrollHeight }));
  expect(sizes.layer).toBeGreaterThanOrEqual(sizes.content - 1);

  const box = (await body.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(body.getByText('Line 120', { exact: true })).toBeAttached();
});

test('TF-031 claiming the open task gives its web components the user as assignee and takes the barrier away without a reload', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(barrierOf(page, 'body')).toBeVisible();
  const assigneeOf = (host: Locator) => host.evaluate((element) => (element as HTMLElement & { userTask?: { assignee?: { id: string } } }).userTask?.assignee?.id);
  expect(await assigneeOf(hostsOf(page).first())).toBeUndefined();

  await actionsOf(page).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByTestId('barrier')).toHaveCount(0);
  for (const host of await hostsOf(page).all()) {
    expect(await assigneeOf(host)).toBe(clara.id);
    expect(await isInert(host)).toBe(false);
  }
  await area(page, 'body').getByRole('button', { name: 'Send hello' }).click();
  await expect(area(page, 'information').getByText('Messages: 0')).toBeVisible();
});

test('TF-038 the cockpit sets no read-only flag and disables no input, with the barrier and without it', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  await page.goto('/tasks/t1');
  await expect(barrierOf(page, 'body')).toBeVisible();
  const flagsOf = () => page.evaluate(() => [...document.querySelectorAll('[data-area] > :not([data-testid="barrier"])')].map((host) => ({
    attributes: host.getAttributeNames().filter((name) => /readonly|disabled/i.test(name)),
    flagged: 'readonly' in host || 'readOnly' in host || 'disabled' in host,
    disabledInside: host.querySelectorAll(':disabled').length,
  })));
  for (const flags of await flagsOf()) expect(flags).toEqual({ attributes: [], flagged: false, disabledInside: 0 });

  await actionsOf(page).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByTestId('barrier')).toHaveCount(0);
  for (const flags of await flagsOf()) expect(flags).toEqual({ attributes: [], flagged: false, disabledInside: 0 });
});

test('TF-043 a suspended task has the barrier with a note, whoever holds it, and a click does not reach the form', async ({ page }) => {
  await answerTasks(page, [reviewTask('paused', { suspendedAt, assignee: clara })]);
  await page.goto('/tasks/paused');
  await expect(area(page, 'body').getByText('Area: body')).toBeVisible();
  for (const name of ['body', 'information', 'actions']) await expect(barrierOf(page, name)).toBeVisible();
  await expect(barrierOf(page, 'body')).toContainText('This task is suspended');
  for (const host of await hostsOf(page).all()) expect(await isInert(host)).toBe(true);
  await area(page, 'body').getByRole('button', { name: 'Send hello' }).click({ force: true });
  await expect(area(page, 'information').getByText('Messages: 0')).toBeVisible();
  await expect(area(page, 'body').getByText('Line 1', { exact: true })).toBeVisible();
});

test('TF-044 a suspended task activated again loses the barrier of the suspension, and the barrier of the claim stays until the user claims', async ({ page }) => {
  const tasks: Held[] = [reviewTask('mine', { suspendedAt, assignee: clara }), reviewTask('free', { suspendedAt }), reviewTask('colleagues', { suspendedAt, assignee: berta })];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);

  await page.goto('/tasks/mine');
  await expect(barrierOf(page, 'body')).toContainText('This task is suspended');
  delete tasks[0].suspendedAt;
  deliver('mine');
  await expect(page.getByTestId('barrier')).toHaveCount(0);
  for (const host of await hostsOf(page).all()) expect(await isInert(host)).toBe(false);
  expect(await hostsOf(page).first().evaluate((element) => (element as HTMLElement & { userTask?: { suspendedAt?: string } }).userTask?.suspendedAt)).toBeUndefined();

  const second = await page.context().newPage();
  await answerTasks(second, tasks);
  const deliverSecond = await answerTheStream(second);
  await second.goto('/tasks/free');
  await expect(barrierOf(second, 'body')).toContainText('This task is suspended');
  delete tasks[1].suspendedAt;
  deliverSecond('free');
  await expect(barrierOf(second, 'body')).toBeVisible();
  await expect(barrierOf(second, 'body')).not.toContainText('This task is suspended');
  await actionsOf(second).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(second.getByTestId('barrier')).toHaveCount(0);
});
