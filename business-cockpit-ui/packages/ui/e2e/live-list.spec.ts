import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, clara, rowOfTask, rowsOf, task } from './cockpitAnswers';

type Held = { id: string; endedAt?: string; endReason?: string; suspendedAt?: string; title?: object };

type Event = { id: string; type?: string; initiator?: string; initiatorKind?: string };

// The update stream of a test stays silent until the test delivers one update of tasks.
const answerTheStream = async (page: Page) => {
  let release: (events: string) => void = () => undefined;
  const opened = new Promise<string>((resolve) => { release = resolve; });
  let connections = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    connections += 1;
    if (connections > 1) return;
    await route.fulfill({ contentType: 'text/event-stream', body: await opened });
  });
  return (events: Event[]) => release(`event: UserTask\ndata: ${JSON.stringify(events.map(({ id, type, ...who }) =>
    ({ event: { id, name: 'UserTask', type: type ?? 'UPDATE', ...who }, source: 'UserTask', timestamp: 1, workflowModuleId: 'orders' })))}\n\n`);
};

const other = { initiatorKind: 'USER', initiator: 'berta.boss' };
const own = { initiatorKind: 'USER', initiator: clara.id };

// The server of a test holds the tasks; a row it answers for a single read is the one of the array.
const answerTasks = async (page: Page, tasks: Held[]) => {
  await answerTheCockpit(page, tasks);
  await page.route(/\/gui\/api\/v1\/usertask\/([^/?]+)(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({ json: tasks.find(({ id }) => id === new URL(route.request().url()).pathname.split('/').at(-1)) });
  });
};

test('LIVE-001 a task created by somebody else appears in the open list without a reload, highlighted as new; one created by the user is not', async ({ page }) => {
  const tasks: Held[] = [task('a'), task('b')];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  tasks.push(task('c'), task('d'));
  deliver([{ id: 'c', type: 'INSERT', ...other }, { id: 'd', type: 'INSERT', ...own }]);
  await expect(rowsOf(page)).toHaveCount(4);
  await expect(rowOfTask(page, 'c')).toHaveClass(/mark-new/);
  await expect(rowOfTask(page, 'd')).not.toHaveClass(/mark-new/);
  await expect(rowOfTask(page, 'a')).not.toHaveClass(/mark-/);
});

test('LIVE-002 a task changed by somebody else is updated in place and highlighted as changed; a change by the user only shows the data', async ({ page }) => {
  const tasks: Held[] = [task('a'), task('b'), task('c')];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  Object.assign(tasks[0], { title: { en: 'Renamed a' } });
  Object.assign(tasks[1], { title: { en: 'Renamed b' } });
  deliver([{ id: 'a', ...other }, { id: 'b', ...own }]);
  await expect(page.getByRole('link', { name: 'Renamed a' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Renamed b' })).toBeVisible();
  await expect(rowsOf(page).filter({ hasText: 'Renamed a' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed b' })).not.toHaveClass(/mark-/);
  await expect(rowOfTask(page, 'c')).not.toHaveClass(/mark-/);
  await expect(rowsOf(page)).toHaveCount(3);
});

test('LIVE-002 a change of the system and of the cockpit is marked like one of another user', async ({ page }) => {
  const tasks: Held[] = [task('a'), task('b')];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  Object.assign(tasks[0], { title: { en: 'Renamed a' } });
  Object.assign(tasks[1], { title: { en: 'Renamed b' } });
  deliver([{ id: 'a', initiatorKind: 'SYSTEM' }, { id: 'b', initiatorKind: 'COCKPIT' }]);
  await expect(rowsOf(page).filter({ hasText: 'Renamed a' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed b' })).toHaveClass(/mark-updated/);
});

test('LIVE-003 an ended task stays and takes the look of its end, a suspended one the look of suspension, and an activated one its normal look back', async ({ page }) => {
  const tasks: Held[] = [task('done'), task('gone'), task('paused'), task('woken', { suspendedAt: '2026-01-02T08:00:00Z' })];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(4);
  await expect(rowOfTask(page, 'woken')).toHaveClass(/state-suspended/);
  Object.assign(tasks[0], { endedAt: '2026-01-02T09:00:00Z', endReason: 'COMPLETED' });
  Object.assign(tasks[1], { endedAt: '2026-01-02T09:00:00Z', endReason: 'CANCELLED' });
  Object.assign(tasks[2], { suspendedAt: '2026-01-02T09:00:00Z' });
  delete tasks[3].suspendedAt;
  deliver(['done', 'gone', 'paused', 'woken'].map((id) => ({ id, ...other })));
  await expect(rowOfTask(page, 'done')).toHaveClass(/state-completed/);
  await expect(rowOfTask(page, 'gone')).toHaveClass(/state-cancelled/);
  await expect(rowOfTask(page, 'paused')).toHaveClass(/state-suspended/);
  await expect(rowOfTask(page, 'woken')).toHaveClass(/state-active/);
  await expect(rowsOf(page)).toHaveCount(4);
});

test('LIVE-004 a row the server no longer returns stays in place, marked as removed', async ({ page }) => {
  const tasks: Held[] = [task('a'), task('b'), task('c')];
  await answerTasks(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  tasks.splice(1, 1);
  deliver([{ id: 'b', type: 'DELETE', ...other }]);
  await expect(rowOfTask(page, 'b')).toHaveClass(/mark-removed/);
  await expect(rowsOf(page)).toHaveCount(3);
  await expect(rowsOf(page).nth(1)).toContainText('Check b');
});
