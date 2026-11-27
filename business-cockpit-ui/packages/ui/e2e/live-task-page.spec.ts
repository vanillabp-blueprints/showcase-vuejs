import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, carl, clara, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const reviewTask = (id: string, extra: object = {}) =>
  task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'review', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module', title: { en: `Review ${id}` }, ...extra });

type Who = { initiator?: string; initiatorKind?: string };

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
  return (id: string, who: Who) =>
    release(`event: UserTask\ndata: ${JSON.stringify([{ event: { id, name: 'UserTask', type: 'UPDATE', ...who }, source: 'UserTask', timestamp: 1, workflowModuleId: 'vue-module' }])}\n\n`);
};

const answerTasks = async (page: Page, tasks: { id: string }[]) => {
  await answerTheCockpit(page, tasks);
  await serveTheModules(page, ['vue-module']);
  const reads: string[] = [];
  await page.route(/\/gui\/api\/v1\/usertask\/([^/?]+)(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    reads.push(route.request().url());
    return route.fulfill({ json: tasks.find(({ id }) => id === new URL(route.request().url()).pathname.split('/').at(-1)) });
  });
  return reads;
};

const toastsOf = (page: Page) => page.getByTestId('toasts').locator('[data-testid^="toast-text"]');

test('TF-011 a change by another user shows a toast with the short form of the name when that user holds or may take the task, and it stays until clicked', async ({ page }) => {
  const tasks = [reviewTask('t1', { assignee: berta })];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();
  deliver('t1', { initiatorKind: 'USER', initiator: berta.id });
  const toast = page.getByTestId('toast-text-info');
  await expect(toast).toContainText(berta.displayShort);
  await expect(toast).not.toContainText(berta.id);
  await page.waitForTimeout(6000);
  await expect(toast).toBeVisible();
  await toast.click();
  await expect(toast).toHaveCount(0);
});

test('TF-011 a candidate user is named by the short form too, a user the task does not know by the user id', async ({ page }) => {
  const tasks = [reviewTask('t1', { candidateUsers: [carl] }), reviewTask('t2')];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();
  deliver('t1', { initiatorKind: 'USER', initiator: carl.id });
  await expect(page.getByTestId('toast-text-info')).toContainText(carl.displayShort);
});

test('TF-011 a user the task does not know is named by the user id', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();
  deliver('t1', { initiatorKind: 'USER', initiator: 'dora.stranger' });
  await expect(page.getByTestId('toast-text-info')).toContainText('dora.stranger');
});

for (const [what, who] of [['the user itself', { initiatorKind: 'USER', initiator: clara.id }], ['the system', { initiatorKind: 'SYSTEM' }], ['the cockpit', { initiatorKind: 'COCKPIT' }]] as const) {
  test(`TF-037 an update made by ${what} reads the task again and shows no toast`, async ({ page }) => {
    const tasks = [reviewTask('t1')];
    const reads = await answerTasks(page, tasks);
    const deliver = await answerTheStream(page);
    await page.goto('/tasks/t1');
    await expect(page.getByText('Area: body')).toBeVisible();
    const before = reads.length;
    deliver('t1', who);
    await expect.poll(() => reads.length).toBeGreaterThan(before);
    await expect(toastsOf(page)).toHaveCount(0);
  });
}

test('TF-037 the toast is decided from the event, so one of another user comes also when the task cannot be read again', async ({ page }) => {
  await answerTasks(page, [reviewTask('t1')]);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();
  await page.route(/\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, (route) => route.fulfill({ status: 500, json: {} }));
  deliver('t1', { initiatorKind: 'USER', initiator: berta.id });
  await expect(page.getByTestId('toast-text-info')).toContainText(berta.id);
});
