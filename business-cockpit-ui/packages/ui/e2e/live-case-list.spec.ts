import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readdirSync, readFileSync } from 'node:fs';
import { answerTheCockpit, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';
import { scrollToRow } from './pagesAnswered';
import { answerTheUpdates } from './updateStream';

const other = { initiatorKind: 'USER', initiator: 'berta.boss' };
const pageSize = 20;

type Held = { id: string; title: { en: string } };
const aCase = (id: string): Held => ({ id, title: { en: `Ride ${id}` }, createdAt: '2026-01-01T08:00:00Z', updatedAt: '2026-01-01T08:00:00Z', workflowModuleId: 'orders', bpmnProcessId: 'TaxiRide', businessId: `C-${id}`, accessibleToUsers: [], accessibleToGroups: [] } as Held);

// The server of a test holds the cases; the pages it answers are recorded.
const answerCases = async (page: Page, cases: Held[]) => {
  const asked: { pageNumber: number; initialTimestamp: string | null }[] = [];
  await answerTheCockpit(page, []);
  await page.route(/\/gui\/api\/v1\/workflow(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { pageNumber } = route.request().postDataJSON() as { pageNumber: number };
    const initialTimestamp = new URL(route.request().url()).searchParams.get('initialTimestamp');
    asked.push({ pageNumber, initialTimestamp });
    const rows = cases.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
    return route.fulfill({ json: { serverTimestamp: initialTimestamp ?? '2026-01-01T00:00:00Z', page: { number: pageNumber, size: pageSize, totalElements: cases.length, totalPages: Math.ceil(cases.length / pageSize) }, workflows: rows } });
  });
  return asked;
};

const rideOf = (page: Page, id: string) => rowsOf(page).filter({ has: page.getByRole('link', { name: `Ride ${id}`, exact: true }) });

test('LIVE-025 no list sends workflowModuleIds or businessIds, so every event is taken; the case list shows what the server reports', async ({ page }) => {
  const sources = readdirSync(new URL('../src/', import.meta.url)).filter((name) => /\.(ts|vue)$/.test(name));
  const senders = sources.filter((name) => /workflowModuleIds|businessIds/.test(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')));
  expect(senders).toEqual([]);

  const cases = [aCase('a'), aCase('b'), aCase('c')];
  await answerCases(page, cases);
  const updates = await answerTheUpdates(page);
  await page.goto('/workflows');
  await expect(rowsOf(page)).toHaveCount(3);
  cases.push(aCase('d'));
  cases[0].title = { en: 'Ride renamed' };
  cases.splice(1, 1);
  updates.deliverCases([{ id: 'd', type: 'INSERT', ...other }, { id: 'a', ...other }, { id: 'b', type: 'DELETE', ...other }]);
  await expect(rideOf(page, 'd')).toHaveClass(/mark-new/);
  await expect(rowsOf(page).filter({ hasText: 'Ride renamed' })).toHaveClass(/mark-updated/);
  await expect(rideOf(page, 'b')).toHaveClass(/mark-removed/);
  await expect(rideOf(page, 'c')).not.toHaveClass(/mark-/);
});

test('LIVE-025 a RELOAD of cases reads the case list again, and a RELOAD of tasks does not', async ({ page }) => {
  const cases = [aCase('a')];
  const asked = await answerCases(page, cases);
  const updates = await answerTheUpdates(page);
  await page.goto('/workflows');
  await expect(rowsOf(page)).toHaveCount(1);
  // The first RELOAD of the stream the list already knew is skipped.
  updates.deliverReload('Workflow');
  await page.waitForTimeout(300);
  cases.push(aCase('b'));
  updates.deliverReload('Workflow');
  await expect(rowsOf(page)).toHaveCount(2);
  const reads = asked.length;
  updates.deliverReload('UserTask');
  await page.waitForTimeout(300);
  expect(asked.length).toBe(reads);
});

test('LIVE-005 a removed row on a page which leaves the window and comes back is counted once, and no row repeats', async ({ page }) => {
  const tasks = Array.from({ length: 80 }, (_, index) => task(`t${index}`));
  await answerTheCockpit(page, []);
  await page.route('**/gui/api/v1/**/count', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: (route.request().postDataJSON() as { filters: { key: string }[] }).filters.map(({ key }) => ({ key, count: tasks.length })) } }));
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { pageNumber } = route.request().postDataJSON() as { pageNumber: number };
    const rows = tasks.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: pageNumber, size: pageSize, totalElements: tasks.length, totalPages: 4 }, userTasks: rows } });
  });
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).not.toHaveCount(0);
  await scrollToRow(page, 20);
  await expect(page.getByRole('link', { name: 'Check t25', exact: true })).toBeVisible();
  tasks.splice(25, 1);
  updates.deliver([{ id: 't25', type: 'DELETE', ...other }]);
  await expect(rowOfTask(page, 't25')).toHaveClass(/mark-removed/);
  await scrollToRow(page, 70);
  await expect(page.getByRole('link', { name: 'Check t79', exact: true })).toBeVisible();
  await scrollToRow(page, 20);
  await expect(page.getByRole('link', { name: 'Check t25', exact: true })).toBeVisible();
  await scrollToRow(page, 40);
  await expect(page.getByRole('link', { name: 'Check t45', exact: true })).toBeVisible();
  const titles = await rowsOf(page).getByRole('link').allTextContents();
  expect(new Set(titles).size).toBe(titles.length);
});

test('LIVE-025 the page of a task reads the task again on a RELOAD of tasks, which a page opened before its stream needs', async ({ page }) => {
  const tasks = [task('t1', { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'review', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module' })];
  await answerTheCockpit(page, tasks);
  await serveTheModules(page, ['vue-module']);
  let reads = 0;
  await page.route(/\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    reads += 1;
    return route.fulfill({ json: tasks[0] });
  });
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();
  const first = reads;
  updates.deliverReload('UserTask');
  await expect.poll(() => reads).toBeGreaterThan(first);
});
