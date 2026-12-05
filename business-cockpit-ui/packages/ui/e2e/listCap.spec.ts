import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { rowsOf } from './cockpitAnswers';
import { answerPagesOf, pagesAsked, rowHeight } from './pagesAnswered';
import { jumpTo, openList, wheelForTenSeconds, wrapperOf } from './wheelCheck';

const limit = 100_000;
const notice = 'Only the first 100,000 entries in the current sort order are listed. Please narrow down the list with more criteria.';

const countEverythingAs = (page: Page, total: number) =>
  page.route('**/gui/api/v1/**/count', (route) => {
    const asked = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: asked.filters.map(({ key }) => ({ key, count: total })) } });
  });

const noticeRow = (page: Page) => page.getByTestId('list-notice');

const openListOf = async (page: Page, total: number) => {
  const listed = await answerPagesOf(page, total);
  await countEverythingAs(page, total);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  return listed;
};

test('SRCH-021 no page is asked for again while it is on its way or in the window, and an answer starts no other request', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/gui/api/')) asked.push(`${request.method()} ${request.url()}`); });
  const listed = await answerPagesOf(page, 2000, 300);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  // Small steps while the first answers are on their way.
  await wrapperOf(page).hover();
  for (let turn = 0; turn < 6; turn++) {
    await page.mouse.wheel(0, rowHeight);
    await page.waitForTimeout(40);
  }
  await expect.poll(() => pagesAsked(listed).length).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(800);
  const pageNumbers = listed.map((one) => one.pageNumber);
  expect(new Set(pageNumbers).size).toBe(pageNumbers.length);

  const requestsSoFar = asked.length;
  await page.waitForTimeout(800);
  expect(asked.length).toBe(requestsSoFar);
});

test('SRCH-022 a list above the limit holds the limit and its count shows the real total', async ({ page }) => {
  const listed = await openListOf(page, 150_000);
  await expect(page.getByTestId('list-toggle')).toContainText('150,000');
  await jumpTo(page, 1);
  await expect(noticeRow(page)).toBeVisible();
  await expect(page.getByRole('link', { name: `Check t${limit - 1}`, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: `Check t${limit}`, exact: true })).toHaveCount(0);
  const listHeight = await wrapperOf(page).evaluate((wrapper) => wrapper.scrollHeight);
  expect(listHeight).toBeGreaterThanOrEqual(limit * rowHeight);
  expect(listHeight).toBeLessThan((limit + 3) * rowHeight);
  expect(Math.max(...pagesAsked(listed))).toBe(limit / 20 - 1);
});

test('SRCH-023 only a capped list shows a notice row after its last entry, which cannot be selected or opened', async ({ page }) => {
  await openListOf(page, limit + 1);
  await jumpTo(page, 1);
  await expect(noticeRow(page)).toHaveText(notice);
  const headerColumns = await page.getByTestId('task-header').locator('th').count();
  expect(await noticeRow(page).locator('td').getAttribute('colspan')).toBe(String(headerColumns));
  expect(await page.locator('tbody tr').last().getAttribute('data-testid')).toBe('list-notice');
  await expect(noticeRow(page).locator('input, a, button')).toHaveCount(0);
  const windows = page.context().pages().length;
  await noticeRow(page).dblclick();
  expect(page.context().pages().length).toBe(windows);
  await expect(page.getByTestId('task-row').locator('input:checked')).toHaveCount(0);

  await page.unrouteAll();
  const small = await openListOf(page, 1000);
  expect(small).toBeDefined();
  await jumpTo(page, 1);
  await expect(page.getByRole('link', { name: 'Check t999', exact: true })).toBeVisible();
  await expect(noticeRow(page)).toHaveCount(0);
});

test('SRCH-024 every count above the limit shows the notice on mouse-over', async ({ page }) => {
  await openListOf(page, limit + 5);
  const toggle = page.getByTestId('list-toggle').getByRole('link', { name: /^All tasks/ });
  await expect(toggle).toHaveAttribute('title', notice);
  await expect(page.getByTestId('list-toggle').getByRole('link', { name: /^Cases/ })).toHaveAttribute('title', notice);
  await expect(page.getByTestId('status-line').getByRole('button', { name: /^Open/ }).first()).toHaveAttribute('title', notice);

  await page.unrouteAll();
  await openListOf(page, limit);
  await expect(page.getByTestId('list-toggle').getByRole('link', { name: /^All tasks/ })).not.toHaveAttribute('title', /.+/);
});

test('SRCH-025 with 1,000,000 entries the wheel check passes and the user scrolls to the notice row', async ({ page }) => {
  await countEverythingAs(page, 1_000_000);
  await wheelForTenSeconds(page, 1_000_000);
  await page.reload();
  await expect(rowsOf(page).first()).toBeVisible();
  await jumpTo(page, 1);
  await expect(noticeRow(page)).toBeVisible();
  await expect(noticeRow(page)).toHaveText(notice);
});

test('SRCH-028 the loading sign shows on the first load only, not while more pages load', async ({ page }) => {
  await answerPagesOf(page, 5000, 600);
  const sign = page.getByTestId('loading-sign');
  await page.goto('/tasks');
  await expect(sign).toBeVisible();
  await expect(rowsOf(page).first()).toBeVisible();
  await expect(sign).toHaveCount(0);

  let shownAgain = false;
  const watching = setInterval(() => { sign.count().then((count) => { if (count > 0) shownAgain = true; }).catch(() => undefined); }, 50);
  await jumpTo(page, 0.5);
  await page.waitForTimeout(300);
  await expect(rowsOf(page).first()).toBeVisible();
  await page.waitForTimeout(1200);
  clearInterval(watching);
  expect(shownAgain).toBe(false);
});

test('SRCH-032 the scroll bar is sized from the smaller of the total and the limit, in rows of the fixed height', async ({ page }) => {
  const sizeOfListWith = async (total: number) => {
    await page.unrouteAll();
    await openListOf(page, total);
    return wrapperOf(page).evaluate((wrapper) => wrapper.scrollHeight - wrapper.querySelector('thead')!.getBoundingClientRect().height);
  };
  for (const [total, rows] of [[5000, 5000], [limit, limit], [limit + 50_000, limit]] as const) {
    const height = await sizeOfListWith(total);
    const noticeRowHeight = total > limit ? 80 : 0;
    expect(Math.abs(height - rows * rowHeight)).toBeLessThanOrEqual(noticeRowHeight + 4);
  }
});
