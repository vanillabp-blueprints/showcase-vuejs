import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { rowHeight, scrollToRow } from './pagesAnswered';
import { answerTheUpdates } from './updateStream';

type Held = { id: string; endedAt?: string; endReason?: string; followUpDate?: string; title?: object };

const other = { initiatorKind: 'USER', initiator: 'berta.boss' };
const pageSize = 20;

// The server of a test holds the tasks. Asked with the timestamp of a look it keeps the rows which ended since; asked without, it leaves them out.
const answerTasks = async (page: Page, tasks: Held[]) => {
  await answerTheCockpit(page, []);
  const asked: { pageNumber: number; initialTimestamp: string | null }[] = [];
  const isOpen = (one: Held) => !one.endedAt && !(one.followUpDate && new Date(one.followUpDate) > new Date());
  await page.route('**/gui/api/v1/**/count', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: (route.request().postDataJSON() as { filters: { key: string }[] }).filters.map(({ key }) => ({ key, count: tasks.filter(isOpen).length })) } }));
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { pageNumber } = route.request().postDataJSON() as { pageNumber: number };
    const initialTimestamp = new URL(route.request().url()).searchParams.get('initialTimestamp');
    asked.push({ pageNumber, initialTimestamp });
    const shown = tasks.filter((one) => initialTimestamp ? !one.followUpDate || isOpen(one) || one.endedAt : isOpen(one));
    const rows = shown.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
    return route.fulfill({ json: { serverTimestamp: initialTimestamp ?? `2026-01-01T00:00:0${asked.length % 10}Z`, page: { number: pageNumber, size: pageSize, totalElements: shown.length, totalPages: Math.ceil(shown.length / pageSize) }, userTasks: rows } });
  });
  return asked;
};

const manyTasks = (count: number): Held[] => Array.from({ length: count }, (_, index) => task(`t${index}`));

test('LIVE-005 scrolling to the end shows every row once while an ended and a removed row are still shown', async ({ page }) => {
  const tasks = manyTasks(45);
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).not.toHaveCount(0);
  Object.assign(tasks[5], { endedAt: '2026-01-02T09:00:00Z', endReason: 'COMPLETED' });
  tasks.splice(3, 1);
  updates.deliver([{ id: 't5', ...other }, { id: 't3', type: 'DELETE', ...other }]);
  await expect(rowOfTask(page, 't3')).toHaveClass(/mark-removed/);
  await expect(rowOfTask(page, 't5')).toHaveClass(/state-completed/);

  await scrollToRow(page, 44);
  await expect(page.getByRole('link', { name: 'Check t44', exact: true })).toBeVisible();
  const titles = await page.getByTestId('task-row').getByRole('link').allTextContents();
  expect(new Set(titles).size).toBe(titles.length);
  // Row 3 is the removed one, so the row 44 of the list is the last task, and the rows between come in order.
  await scrollToRow(page, 20);
  await expect(page.getByRole('link', { name: 'Check t20', exact: true })).toBeVisible();
  expect(await rowsOf(page).first().boundingBox().then((box) => box?.height)).toBe(rowHeight);
});

test('LIVE-005 a second change keeps the window as long as it was', async ({ page }) => {
  const tasks = manyTasks(45);
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).not.toHaveCount(0);
  tasks.splice(3, 1);
  updates.deliver([{ id: 't3', type: 'DELETE', ...other }]);
  await expect(rowOfTask(page, 't3')).toHaveClass(/mark-removed/);
  Object.assign(tasks[10], { title: { en: 'Renamed' } });
  updates.deliver([{ id: tasks[10].id, ...other }]);
  await expect(page.getByRole('link', { name: 'Renamed' })).toBeVisible();
  await scrollToRow(page, 44);
  await expect(page.getByRole('link', { name: 'Check t44', exact: true })).toBeVisible();
  const titles = await page.getByTestId('task-row').getByRole('link').allTextContents();
  expect(new Set(titles).size).toBe(titles.length);
});

test('LIVE-006 the counts update after a change', async ({ page }) => {
  const tasks = manyTasks(2);
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  const statusLine = page.getByTestId('status-line');
  await expect(statusLine.getByRole('button', { name: /^All open \(2\)/ })).toBeVisible();
  tasks.push(task('c'));
  updates.deliver([{ id: 'c', type: 'INSERT', ...other }]);
  await expect(statusLine.getByRole('button', { name: /^All open \(3\)/ })).toBeVisible();
});

test('LIVE-007 the acknowledge button loads the list again with a new timestamp, which removes the marks and the ended rows', async ({ page }) => {
  const tasks = manyTasks(3);
  const asked = await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  Object.assign(tasks[0], { endedAt: '2026-01-02T09:00:00Z', endReason: 'COMPLETED' });
  Object.assign(tasks[1], { title: { en: 'Renamed' } });
  tasks.push(task('d'));
  updates.deliver([{ id: 't0', ...other }, { id: 't1', ...other }, { id: 'd', type: 'INSERT', ...other }]);
  await expect(rowOfTask(page, 'd')).toHaveClass(/mark-new/);
  await expect(rowsOf(page)).toHaveCount(4);
  const before = asked.length;
  await page.getByRole('button', { name: 'Acknowledge changes' }).click();
  await expect(rowsOf(page)).toHaveCount(3);
  await expect(rowOfTask(page, 't0')).toHaveCount(0);
  await expect(page.locator('[class*="mark-"]')).toHaveCount(0);
  expect(asked.slice(before).every((one) => one.initialTimestamp === null || one.pageNumber > 0)).toBe(true);
  expect(asked.slice(before).some((one) => one.pageNumber === 0 && one.initialTimestamp === null)).toBe(true);
});

test('LIVE-010 a RELOAD event reads the list again with the timestamp of the look, so the marks and the ended rows stay', async ({ page }) => {
  const tasks = manyTasks(3);
  const asked = await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  tasks.push(task('d'));
  Object.assign(tasks[0], { endedAt: '2026-01-02T09:00:00Z', endReason: 'COMPLETED' });
  updates.deliver([{ id: 't0', ...other }, { id: 'd', type: 'INSERT', ...other }]);
  await expect(rowOfTask(page, 'd')).toHaveClass(/mark-new/);
  tasks.push(task('e'));
  const before = asked.length;
  updates.deliver([{ id: '', type: 'RELOAD' }]);
  await expect(rowOfTask(page, 'e')).toBeVisible();
  await expect(rowOfTask(page, 'd')).toHaveClass(/mark-new/);
  await expect(rowOfTask(page, 't0')).toHaveClass(/state-completed/);
  expect(asked.slice(before).length).toBeGreaterThan(0);
  expect(asked.slice(before).every((one) => one.initialTimestamp !== null)).toBe(true);
});

test('LIVE-011 a task whose follow-up date has come appears in the open list without a reload', async ({ page }) => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  const tasks: Held[] = [task('a'), task('b', { followUpDate: tomorrow })];
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  tasks[1].followUpDate = '2026-01-01T00:00:00Z';
  updates.deliver([{ id: 'b', type: 'FOLLOWUP' }]);
  await expect(rowOfTask(page, 'b')).toBeVisible();
  await expect(rowsOf(page)).toHaveCount(2);
});

test('LIVE-012 when the server ends the stream, the user interface connects again within one second', async ({ page }) => {
  await answerTasks(page, manyTasks(1));
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect.poll(() => updates.connectedAt.length).toBe(1);
  updates.deliverPing();
  await expect.poll(() => updates.connectedAt.length, { timeout: 1500 }).toBe(2);
  expect(updates.connectedAt[1] - updates.connectedAt[0]).toBeLessThan(1000);
});
