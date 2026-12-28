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

const measureOnce = async (devTools: CDPSession): Promise<Measured> => {
  await devTools.send('HeapProfiler.collectGarbage');
  const { usedSize } = await devTools.send('Runtime.getHeapUsage');
  const { documents, nodes } = await devTools.send('Memory.getDOMCounters');
  return { heap: usedSize, nodes: documents + nodes };
};

// The browser lets go of a page it has left about a second later, and no collection frees it before. So this collects until
// nothing has become less for a while. What is really kept stays, however long it waits.
const measure = async (devTools: CDPSession): Promise<Measured> => {
  let lowest = await measureOnce(devTools);
  for (let quietFor = 0; quietFor < 8; quietFor += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const now = await measureOnce(devTools);
    if (now.heap < lowest.heap * 0.99 || now.nodes < lowest.nodes) quietFor = -1;
    lowest = { heap: Math.min(now.heap, lowest.heap), nodes: Math.min(now.nodes, lowest.nodes) };
  }
  return lowest;
};

// What each round leaves behind. The nodes have to come back every time. The heap may grow by more than ten percent in one
// step only: the JavaScript engine enlarges tables of its own now and then, by up to 3 MB at once, and keeps them. A leak
// of the cockpit grows in every step.
const expectToComeBack = (rounds: Measured[]) => {
  for (const { nodes } of rounds) expect(nodes).toBeLessThan(rounds[0].nodes * 1.1);
  const heaps = rounds.map(({ heap }) => heap);
  const grown = heaps.slice(1).filter((heap, index) => heap >= heaps[index] * 1.1);
  expect(grown.length, `heap after each round: ${heaps.join(', ')}`).toBeLessThanOrEqual(1);
  expect(heaps.at(-1), `heap after each round: ${heaps.join(', ')}`).toBeLessThan(heaps[0] * 1.1 + 3_000_000);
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
  expectToComeBack(measured);
});

test('SRCH-018 opening and leaving the list again brings heap and DOM nodes back', async ({ page }) => {
  test.setTimeout(120_000);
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
  const visits = [await visit(), await visit(), await visit()];
  expectToComeBack(visits.map(({ mounted }) => mounted));
  expectToComeBack(visits.map(({ left }) => left));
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
