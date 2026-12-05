import { expect, test, type Page } from '@playwright/test';
import { rowsOf } from './cockpitAnswers';
import { answerPagesOf, rowHeight } from './pagesAnswered';

export const wrapperOf = (page: Page) => page.locator('.v-table__wrapper');

// Placeholder rows which lie inside the visible part of the list.
export const placeholdersInView = (page: Page): Promise<number> =>
  wrapperOf(page).evaluate((wrapper) => {
    const area = wrapper.getBoundingClientRect();
    const header = wrapper.querySelector('thead')!.getBoundingClientRect().height;
    return [...wrapper.querySelectorAll('tr.empty-row')].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.bottom > area.top + header && box.top < area.bottom;
    }).length;
  });

// The mouse wheel, a few rows at a time; the placeholders in view are counted after each turn.
export const turnWheel = async (page: Page, turns: number, rows: number, pauseMs: number): Promise<number> => {
  await wrapperOf(page).hover();
  let seen = 0;
  for (let turn = 0; turn < turns; turn++) {
    await page.mouse.wheel(0, rows * rowHeight);
    await page.waitForTimeout(pauseMs);
    seen += await placeholdersInView(page);
  }
  return seen;
};

export const jumpTo = (page: Page, share: number) =>
  wrapperOf(page).evaluate((wrapper, at) => { wrapper.scrollTop = (wrapper.scrollHeight - wrapper.clientHeight) * at; }, share);

export const openList = async (page: Page, total: number, delayOfAnswer = 0, path = '/tasks') => {
  const listed = await answerPagesOf(page, total, delayOfAnswer);
  await page.goto(path);
  await expect(rowsOf(page).first()).toBeVisible();
  return listed;
};


// The wheel check of the list: ten seconds of wheel turns show no placeholder and drop few frames, a jump to the end fills up at once.
export const wheelForTenSeconds = async (page: Page, total: number) => {
  test.setTimeout(120_000);
  await openList(page, total, 50);
  // Firefox reports no long frames, so its frames are not counted.
  const countsFrames = await page.evaluate(() => {
    const entryType = ['long-animation-frame', 'longtask'].find((type) => PerformanceObserver.supportedEntryTypes.includes(type));
    (window as unknown as { longFrames: number }).longFrames = 0;
    if (!entryType) return false;
    new PerformanceObserver((entries) => { (window as unknown as { longFrames: number }).longFrames += entries.getEntries().filter((entry) => entry.duration > 50).length; })
      .observe({ type: entryType, buffered: false });
    return true;
  });
  const startedAt = Date.now();
  let seen = 0;
  while (Date.now() - startedAt < 10_000) seen += await turnWheel(page, 10, 2, 40);
  expect(seen).toBe(0);
  if (countsFrames) expect(await page.evaluate(() => (window as unknown as { longFrames: number }).longFrames)).toBeLessThanOrEqual(5);

  await jumpTo(page, 1);
  await expect.poll(() => placeholdersInView(page), { timeout: 3000 }).toBe(0);
};
