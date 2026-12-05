import { type CDPSession, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { rowsOf } from './cockpitAnswers';
import { pagesAsked, rowHeight } from './pagesAnswered';
import { jumpTo, openList, placeholdersInView, turnWheel, wheelForTenSeconds, wrapperOf } from './wheelCheck';

// The scroll bar dragged from the top to the bottom, `step` pixels per frame, and back up when asked.
const dragThroughList = (page: Page, step: number, andBack = true) =>
  wrapperOf(page).evaluate(async (wrapper, [by, back]) => {
    const nextFrame = () => new Promise((next) => requestAnimationFrame(next));
    while (wrapper.scrollTop + wrapper.clientHeight < wrapper.scrollHeight - 1) { wrapper.scrollTop += by; await nextFrame(); }
    while (back && wrapper.scrollTop > 0) { wrapper.scrollTop -= by; await nextFrame(); }
  }, [step, andBack] as const);

type Measured = { heap: number; nodes: number };

const measure = async (devTools: CDPSession): Promise<Measured> => {
  // One pass leaves garbage that only the next pass frees, and the pass is not finished when a busy machine answers early.
  for (const _ of [1, 2, 3]) {
    await devTools.send('HeapProfiler.collectGarbage');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const { usedSize } = await devTools.send('Runtime.getHeapUsage');
  const { documents, nodes } = await devTools.send('Memory.getDOMCounters');
  return { heap: usedSize, nodes: documents + nodes };
};

const expectWithinTenPercent = (now: Measured, base: Measured) => {
  expect(now.heap).toBeLessThan(base.heap * 1.1);
  expect(now.nodes).toBeLessThan(base.nodes * 1.1);
};

test('SRCH-015 scrolling up and down shows no empty rows while pages load', async ({ page }) => {
  await openList(page, 2000, 150);
  await page.waitForTimeout(400);
  expect(await turnWheel(page, 40, 3, 60)).toBe(0);
  expect(await turnWheel(page, 30, -3, 60)).toBe(0);
});

test('SRCH-016 the mouse wheel for ten seconds drops few frames and shows no placeholder, a dragged scroll bar fills up at once', async ({ page }) => {
  await wheelForTenSeconds(page, 30_000);
});

test('SRCH-017 scrolling the whole list down and up three times keeps heap and DOM nodes', async ({ page }) => {
  test.setTimeout(300_000);
  await openList(page, 30_000);
  const devTools = await page.context().newCDPSession(page);
  const measured: Measured[] = [];
  for (const step of [480, 4800, 480 * 3]) {
    await dragThroughList(page, step);
    await page.waitForTimeout(300);
    measured.push(await measure(devTools));
  }
  expectWithinTenPercent(measured[1], measured[0]);
  expectWithinTenPercent(measured[2], measured[0]);
});

test('SRCH-018 opening and leaving the list again brings heap and DOM nodes back', async ({ page }) => {
  await openList(page, 3000);
  const devTools = await page.context().newCDPSession(page);
  const openFromMenu = async (screen: string) => {
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu').locator(`[data-menu-part="${screen}"]`).click();
  };
  // One visit: the list is left for the case list (a list too) and opened again, scrolled through, and measured with the list mounted;
  // then it is left for a screen without a list and measured there, so that what the list held is shown to be gone.
  const visit = async (): Promise<{ mounted: Measured; left: Measured }> => {
    await openFromMenu('cases');
    await expect(page).toHaveURL(/workflows/);
    await openFromMenu('all-tasks');
    await expect(rowsOf(page).first()).toBeVisible();
    await dragThroughList(page, 960);
    await page.waitForTimeout(300);
    const mounted = await measure(devTools);
    await openFromMenu('notifications');
    await expect(page).toHaveURL(/notifications/);
    await page.waitForTimeout(300);
    return { mounted, left: await measure(devTools) };
  };
  const first = await visit();
  for (const _ of [2, 3]) {
    const again = await visit();
    expectWithinTenPercent(again.mounted, first.mounted);
    expectWithinTenPercent(again.left, first.left);
  }
});

test('SRCH-019 after jumps on the scroll bar every visible row shows its data within 3 seconds', async ({ page }) => {
  await openList(page, 30_000, 100);
  for (const share of [0.37, 0.71, 0.12]) {
    await jumpTo(page, share);
    // The rows are there before their data is, so the count of placeholders can be trusted.
    await expect.poll(() => placeholdersInView(page), { timeout: 1000 }).toBeGreaterThan(0);
    await expect.poll(() => placeholdersInView(page), { timeout: 3000 }).toBe(0);
    await expect(rowsOf(page).first()).toBeVisible();
    expect(await rowsOf(page).count()).toBeGreaterThan(5);
  }
});

test('SRCH-020 a fast drag of the scroll bar asks only for the pages where it stops', async ({ page }) => {
  const listed = await openList(page, 30_000);
  await expect.poll(() => pagesAsked(listed)).toEqual([0, 1]);
  await dragThroughList(page, 60_000, false);
  await expect(page.getByRole('link', { name: 'Check t29999', exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  const lastPage = 1499;
  const passed = pagesAsked(listed).filter((number) => number > 1 && number < lastPage - 3);
  expect(passed).toEqual([]);
});
