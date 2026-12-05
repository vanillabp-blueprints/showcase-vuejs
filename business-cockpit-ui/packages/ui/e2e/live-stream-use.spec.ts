import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readdirSync, readFileSync } from 'node:fs';
import { answerTheCockpit, clara, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { answerTheUpdates } from './updateStream';

type Held = { id: string; title?: { en: string } };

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

const rename = (tasks: Held[], ids: string[]) =>
  tasks.filter(({ id }) => ids.includes(id)).forEach((one) => Object.assign(one, { title: { en: `Renamed ${one.id}` } }));

test('LIVE-019 a change of the system or the cockpit is read again and highlighted; only a change of the user is not', async ({ page }) => {
  const tasks: Held[] = ['a', 'b', 'c', 'd'].map((id) => task(id));
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(4);
  rename(tasks, ['a', 'b', 'c', 'd']);
  updates.deliver([
    { id: 'a', initiatorKind: 'SYSTEM' },
    { id: 'b', initiatorKind: 'COCKPIT' },
    { id: 'c', ...own },
    { id: 'd', ...other },
  ]);
  await expect(page.getByRole('link', { name: 'Renamed c' })).toBeVisible();
  await expect(rowsOf(page).filter({ hasText: 'Renamed a' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed b' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed d' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed c' })).not.toHaveClass(/mark-/);
});

test('LIVE-020 the event decides whether a change is the own one; a row with several events is marked unless all are the own', async ({ page }) => {
  const tasks: Held[] = ['a', 'b', 'c'].map((id) => task(id));
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  rename(tasks, ['a', 'b', 'c']);
  updates.deliver([
    { id: 'a', ...own }, { id: 'a', ...own },
    { id: 'b', ...own }, { id: 'b', ...other },
    // The row read again says nothing about who changed it; the event alone decides.
    { id: 'c', initiatorKind: 'USER', initiator: clara.id },
  ]);
  await expect(page.getByRole('link', { name: 'Renamed a' })).toBeVisible();
  await expect(rowsOf(page).filter({ hasText: 'Renamed a' })).not.toHaveClass(/mark-/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed b' })).toHaveClass(/mark-updated/);
  await expect(rowsOf(page).filter({ hasText: 'Renamed c' })).not.toHaveClass(/mark-/);
});

// No list of the cockpit limits itself to workflow modules, so no event is skipped by its module.
test('LIVE-021 not chosen: no list of the cockpit sends workflowModuleIds, so every event is taken', async () => {
  const sources = readdirSync(new URL('../src/', import.meta.url)).filter((name) => /\.(ts|vue)$/.test(name));
  const senders = sources.filter((name) => /workflowModuleIds/.test(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')));
  expect(senders).toEqual([]);
});

test('LIVE-022 a stream that waits for its next attempt connects at once before an ordinary request', async ({ page }) => {
  // The pauses of the stream never end by themselves, only a request of the page ends one.
  await page.clock.install();
  await answerTasks(page, [task('a')]);
  const updates = await answerTheUpdates(page);
  updates.refuseNext(...Array<'lost'>(20).fill('lost'));
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await page.waitForTimeout(500);
  const connections = updates.connectedAt.length;
  expect(connections).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'My tasks' }).first().click();
  // Each request of the navigation ends the pause the stream took after its last loss.
  await expect.poll(() => updates.connectedAt.length).toBeGreaterThan(connections);
});

test('LIVE-023 a tab opens one update stream, which every list of the tab uses; a task opens in a tab of its own, with its own', async ({ page }) => {
  const tasks: Held[] = ['a', 'b'].map((id) => task(id));
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  await page.getByRole('link', { name: 'My tasks' }).first().click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await page.getByRole('link', { name: 'All tasks' }).first().click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(rowsOf(page)).toHaveCount(2);
  expect(updates.connectedAt.length).toBe(1);
  rename(tasks, ['b']);
  updates.deliver([{ id: 'b', ...other }]);
  await expect(page.getByRole('link', { name: 'Renamed b' })).toBeVisible();
});
