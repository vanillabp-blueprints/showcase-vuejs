import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { answerTheCockpit, rowOfTask, rowsOf, task } from './cockpitAnswers';
import { scrollToRow } from './pagesAnswered';
import { answerTheUpdates } from './updateStream';

type Held = { id: string; title?: { en: string } };

const other = { initiatorKind: 'USER', initiator: 'berta.boss' };
const pageSize = 20;

// The server of a test holds the tasks; asked with a search it returns the tasks whose title has the word.
const answerTasks = async (page: Page, tasks: Held[]) => {
  await answerTheCockpit(page, []);
  const asked: { pageNumber: number; searchQueries?: { query: string }[] }[] = [];
  await page.route('**/gui/api/v1/**/count', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: (route.request().postDataJSON() as { filters: { key: string }[] }).filters.map(({ key }) => ({ key, count: tasks.length })) } }));
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON() as { pageNumber: number; searchQueries?: { query: string }[] };
    asked.push(body);
    const words = (body.searchQueries ?? []).map(({ query }) => query.toLowerCase());
    const shown = tasks.filter((one) => words.every((word) => (one.title?.en ?? '').toLowerCase().includes(word)));
    const rows = shown.slice(body.pageNumber * pageSize, (body.pageNumber + 1) * pageSize);
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: body.pageNumber, size: pageSize, totalElements: shown.length, totalPages: Math.ceil(shown.length / pageSize) }, userTasks: rows } });
  });
  return asked;
};

const manyTasks = (count: number): Held[] => Array.from({ length: count }, (_, index) => task(`t${index}`));

test('LIVE-013 after a lost connection the pause before connecting again grows up to 15 seconds', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await answerTasks(page, manyTasks(1));
  const updates = await answerTheUpdates(page);
  let lost = 0;
  page.on('requestfailed', (request) => { if (request.url().endsWith('/gui/api/v1/updates')) lost += 1; });
  // The page has noticed the loss, and has set the timer for the next connection.
  const pageNoticedLoss = async (count: number) => {
    await expect.poll(() => lost).toBe(count);
    await page.evaluate(() => undefined);
  };
  await page.goto('/tasks');
  await expect.poll(() => updates.connectedAt.length).toBe(1);
  // The requests of the page end a pause at once; the losses start when the page is quiet.
  await page.waitForTimeout(500);
  // From here on the time of the page stands still, apart from the steps of this test. Without that, the time the test itself
  // needs on a busy machine counts as part of a pause.
  await page.clock.pauseAt(60_000);
  updates.refuseNext('lost', 'lost', 'lost', 'lost', 'lost', 'lost', 'lost');
  updates.deliverPing();
  await page.waitForTimeout(100);
  await page.clock.fastForward(150);
  await expect.poll(() => updates.connectedAt.length).toBe(2);
  for (const [index, pause] of [1000, 2000, 4000, 8000, 15000, 15000].entries()) {
    const connections = index + 2;
    await pageNoticedLoss(index + 1);
    await page.clock.fastForward(pause - 500);
    await page.waitForTimeout(100);
    expect(updates.connectedAt.length).toBe(connections);
    await page.clock.fastForward(600);
    await expect.poll(() => updates.connectedAt.length).toBe(connections + 1);
  }
});

test('LIVE-014 when connecting again answers 401, the user interface stops trying and goes to the login', async ({ page }) => {
  await answerTasks(page, manyTasks(1));
  const updates = await answerTheUpdates(page);
  await page.route('**/oauth2/authorization/keycloak', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Login of the provider</h1>' }));
  await page.goto('/tasks');
  await expect.poll(() => updates.connectedAt.length).toBe(1);
  updates.refuseNext(401);
  updates.deliverPing();
  await expect(page).toHaveURL(/\/oauth2\/authorization\/keycloak$/);
  expect(updates.connectedAt.length).toBe(2);
});

test('LIVE-015 the selection stays when the list updates and when the row leaves the window', async ({ page }) => {
  const tasks = manyTasks(3);
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  await rowOfTask(page, 't0').getByRole('checkbox').first().check();
  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  Object.assign(tasks[2], { title: { en: 'Renamed' } });
  updates.deliver([{ id: 't2', ...other }]);
  await expect(page.getByRole('link', { name: 'Renamed' })).toBeVisible();
  await expect(rowOfTask(page, 't0').getByRole('checkbox').first()).toBeChecked();
  tasks.splice(1, 1);
  updates.deliver([{ id: 't1', type: 'DELETE', ...other }]);
  await expect(rowOfTask(page, 't1')).toHaveClass(/mark-removed/);
  await expect(rowOfTask(page, 't0').getByRole('checkbox').first()).toBeChecked();
  await expect(rowOfTask(page, 't1').getByRole('checkbox').first()).toBeChecked();
  await expect(page.getByTestId('task-row').filter({ has: page.getByRole('link', { name: 'Renamed' }) }).getByRole('checkbox').first()).not.toBeChecked();
});

test('LIVE-016 an update reads only the pages of the loaded window again', async ({ page }) => {
  const tasks = manyTasks(100);
  const asked = await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).not.toHaveCount(0);
  await scrollToRow(page, 90);
  await expect(page.getByRole('link', { name: 'Check t90', exact: true })).toBeVisible();
  asked.length = 0;
  Object.assign(tasks[90], { title: { en: 'Renamed' } });
  updates.deliver([{ id: 't90', ...other }]);
  await expect(page.getByRole('link', { name: 'Renamed' })).toBeVisible();
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.length).toBeLessThanOrEqual(2);
  expect(asked.every(({ pageNumber }) => pageNumber >= 3)).toBe(true);
});

test('LIVE-017 the update events are typed by the generated client and the stream is opened by it', () => {
  const source = readFileSync(new URL('../src/updates.ts', import.meta.url), 'utf8');
  expect(source).toMatch(/import \{[^}]*UserTaskUpdate[^}]*\} from '\.\/generated\/cockpit-gui-api'/);
  expect(source).not.toMatch(/\btype \w*(Update|Event)\w* =/);
});

test('LIVE-018 after a live update a filtered list shows only rows that match the filter', async ({ page }) => {
  const tasks: Held[] = [{ ...task('a'), title: { en: 'Meier a' } }, { ...task('b'), title: { en: 'Meier b' } }, { ...task('c'), title: { en: 'Schulz c' } }];
  await answerTasks(page, tasks);
  const updates = await answerTheUpdates(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  const search = page.getByRole('textbox', { name: 'Search' });
  await search.fill('Meier');
  await search.press('Enter');
  await expect(rowsOf(page)).toHaveCount(2);

  tasks.push({ ...task('d'), title: { en: 'Schulz d' } }, { ...task('e'), title: { en: 'Meier e' } });
  updates.deliver([{ id: 'd', type: 'INSERT', ...other }, { id: 'e', type: 'INSERT', ...other }]);
  await expect(page.getByRole('link', { name: 'Meier e' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Schulz d' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Schulz c' })).toHaveCount(0);
  await expect(rowsOf(page)).toHaveCount(3);
});
