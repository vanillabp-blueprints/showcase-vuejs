import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, rowsOf, task } from './cockpitAnswers';

const rowHeight = 48;
const pageSize = 20;
const modules = ['orders', 'billing', 'shipping'];

type Listed = { pageNumber: number; pageSize: number; mode: string; initialTimestamp: string | null; serverTimestamp: string };

const taskAt = (index: number) => task(`t${index}`, { workflowModuleId: modules[index % modules.length] });

// The cockpit answers the pages of a list of `total` tasks; what the list asks for is recorded.
const answerPagesOf = async (page: Page, total: number) => {
  await answerTheCockpit(page, []);
  const listed: Listed[] = [];
  let looks = 0;
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const asked = route.request().postDataJSON() as { pageNumber: number; pageSize: number; mode: string };
    const { searchParams } = new URL(route.request().url());
    const initialTimestamp = searchParams.get('initialTimestamp');
    const serverTimestamp = initialTimestamp ?? `2026-01-01T00:00:0${looks++}Z`;
    listed.push({ ...asked, initialTimestamp, serverTimestamp });
    const first = asked.pageNumber * asked.pageSize;
    const userTasks = Array.from({ length: Math.max(0, Math.min(asked.pageSize, total - first)) }, (_, index) => taskAt(first + index));
    return route.fulfill({ json: { serverTimestamp, page: { number: asked.pageNumber, size: asked.pageSize, totalElements: total, totalPages: Math.ceil(total / asked.pageSize) }, userTasks } });
  });
  return listed;
};

const scrollToRow = (page: Page, index: number) =>
  page.locator('.v-table__wrapper').evaluate((wrapper, top) => { wrapper.scrollTop = top; }, index * rowHeight);

const pagesAsked = (listed: Listed[]) => [...new Set(listed.map((one) => one.pageNumber))].sort((a, b) => a - b);

test('SRCH-012 every request sets the page size and the primary filter', async ({ page }) => {
  const listed = await answerPagesOf(page, 1000);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await page.getByTestId('status-line').getByRole('button', { name: /^Closed/ }).click();
  await expect.poll(() => listed.some((one) => one.mode === 'ClosedTasksOnly')).toBe(true);
  await scrollToRow(page, 300);
  await expect.poll(() => listed.some((one) => one.pageNumber >= 14)).toBe(true);
  expect(listed.every((one) => one.pageSize === pageSize)).toBe(true);
  expect(listed[0].mode).toBe('OpenTasksWithoutFollowUp');
  expect(listed.filter((one) => one.pageNumber >= 14).every((one) => one.mode === 'ClosedTasksOnly')).toBe(true);
});

test('SRCH-011 every request after the first sends the timestamp of the first answer', async ({ page }) => {
  const listed = await answerPagesOf(page, 1000);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await expect.poll(() => listed.length).toBeGreaterThan(1);
  expect(listed[0].initialTimestamp).toBeNull();
  await scrollToRow(page, 400);
  await expect.poll(() => listed.some((one) => one.pageNumber === 20)).toBe(true);
  expect(listed.slice(1).every((one) => one.initialTimestamp === listed[0].serverTimestamp)).toBe(true);

  // A new look at the list starts a new timestamp.
  const before = listed.length;
  await page.getByTestId('status-line').getByRole('button', { name: /^All open/ }).click();
  await expect.poll(() => listed.length).toBeGreaterThan(before);
  expect(listed[before].initialTimestamp).toBeNull();
});

test('SRCH-010 the list draws a window of pages and drops the far ones', async ({ page }) => {
  const listed = await answerPagesOf(page, 1000);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await expect.poll(() => pagesAsked(listed)).toEqual([0, 1]);

  await scrollToRow(page, 400);
  await expect(page.getByRole('link', { name: 'Check t400', exact: true })).toBeVisible();
  await expect.poll(() => pagesAsked(listed)).toEqual(expect.arrayContaining([0, 1, 19, 20, 21]));
  expect(await rowsOf(page).count()).toBeLessThan(100);
  expect((await rowsOf(page).first().boundingBox())?.height).toBe(rowHeight);
  await expect(page.getByRole('link', { name: 'Check t0', exact: true })).toHaveCount(0);

  // Page 0 left the window, so it is asked again when the list comes back.
  await scrollToRow(page, 0);
  await expect(page.getByRole('link', { name: 'Check t0', exact: true })).toBeVisible();
  expect(listed.filter((one) => one.pageNumber === 0).length).toBe(2);
});

test('SRCH-014 a taller list area holds more rows in its window than a shorter one', async ({ page }) => {
  const heldIn = async (height: number) => {
    await page.setViewportSize({ width: 1280, height });
    const listed = await answerPagesOf(page, 1000);
    await page.goto('/tasks');
    await expect(rowsOf(page).first()).toBeVisible();
    await page.waitForTimeout(500);
    return { rows: await rowsOf(page).count(), pages: pagesAsked(listed).length };
  };
  const short = await heldIn(500);
  await page.unrouteAll();
  const tall = await heldIn(1400);
  expect(tall.rows).toBeGreaterThan(short.rows);
  expect(tall.pages).toBeGreaterThanOrEqual(short.pages);
});

test('SRCH-013 scrolling through 30,000 tasks of three modules keeps the heap below 150 MB, for each primary filter', async ({ page }) => {
  test.setTimeout(300_000);
  const limit = 150 * 1024 * 1024;
  await answerPagesOf(page, 30_000);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  const devTools = await page.context().newCDPSession(page);
  for (const name of [/^Open/, /^All open/, /^Closed/]) {
    await page.getByTestId('status-line').getByRole('button', { name }).click();
    await expect(rowsOf(page).first()).toBeVisible();
    await page.locator('.v-table__wrapper').evaluate(async (wrapper) => {
      wrapper.scrollTop = 0;
      const step = 2400;
      while (wrapper.scrollTop + wrapper.clientHeight < wrapper.scrollHeight - 1) {
        wrapper.scrollTop += step;
        await new Promise((next) => requestAnimationFrame(next));
      }
    });
    await expect(page.getByRole('link', { name: 'Check t29999', exact: true })).toBeVisible();
    await page.waitForTimeout(500);
    await devTools.send('HeapProfiler.collectGarbage');
    const { usedSize } = await devTools.send('Runtime.getHeapUsage');
    expect(usedSize).toBeLessThan(limit);
  }
});
