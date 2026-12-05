import { mkdirSync, writeFileSync } from 'node:fs';
import { type CDPSession, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { rowsOf } from './cockpitAnswers';
import { pagesAsked, type Listed } from './pagesAnswered';
import { jumpTo, openList, wrapperOf } from './wheelCheck';

// The measurement of a list. Run it again with: npx playwright test --project chromium --grep SRCH-031
// It writes test-results/measurement-<list>.json, one value set per step.
const lists = [
  { name: 'all-tasks', path: '/tasks', other: /^Cases/, otherPath: /workflows/ },
  { name: 'my-tasks', path: '/my-tasks', other: /^Cases/, otherPath: /workflows/ },
  { name: 'cases', path: '/workflows', other: /^My tasks/, otherPath: /my-tasks/ },
];

type Value = {
  step: string;
  heapBytes: number;
  domNodes: number;
  eventListeners: number;
  pageRequests: number;
  pagesAsked: number[];
  emptyRowsRightAway: number;
  emptyRowsAfter3Seconds: number;
};

const emptyRowsOf = (page: Page): Promise<number> => page.locator('tr.empty-row').count();

const drag = (page: Page, step: number, andBack: boolean) =>
  wrapperOf(page).evaluate(async (wrapper, [by, back]) => {
    const nextFrame = () => new Promise((next) => requestAnimationFrame(next));
    while (wrapper.scrollTop + wrapper.clientHeight < wrapper.scrollHeight - 1) { wrapper.scrollTop += by; await nextFrame(); }
    while (back && wrapper.scrollTop > 0) { wrapper.scrollTop -= by; await nextFrame(); }
  }, [step, andBack] as const);

const valueOf = async (page: Page, devTools: CDPSession, listed: Listed[], step: string): Promise<Value> => {
  const emptyRowsRightAway = await emptyRowsOf(page);
  await devTools.send('HeapProfiler.collectGarbage');
  const { usedSize } = await devTools.send('Runtime.getHeapUsage');
  const counters = await devTools.send('Memory.getDOMCounters');
  await page.waitForTimeout(3000);
  return {
    step,
    heapBytes: usedSize,
    domNodes: counters.documents + counters.nodes,
    eventListeners: counters.jsEventListeners,
    pageRequests: listed.length,
    pagesAsked: pagesAsked(listed),
    emptyRowsRightAway,
    emptyRowsAfter3Seconds: await emptyRowsOf(page),
  };
};

for (const { name, path, other, otherPath } of lists) {
  test(`SRCH-031 measurement of the list ${name}: slow and fast scrolling, jumps, leaving and coming back`, async ({ page }) => {
    test.setTimeout(600_000);
    const listed = await openList(page, 6000, 20, path);
    const devTools = await page.context().newCDPSession(page);
    const values: Value[] = [];
    const note = async (step: string) => { values.push(await valueOf(page, devTools, listed, step)); };

    await note('loaded');
    await drag(page, 240, true);
    await note('after slow scrolling to the end and back');
    await drag(page, 4800, true);
    await note('after fast scrolling to the end and back');
    for (const share of [0.37, 0.71, 0.12]) {
      await jumpTo(page, share);
      await expect(rowsOf(page).first()).toBeVisible();
      await note(`after the jump to ${Math.round(share * 100)} %`);
    }
    for (const time of ['first', 'second']) {
      await page.getByRole('link', { name: other }).first().click();
      await expect(page).toHaveURL(otherPath);
      await page.goBack();
      await expect(rowsOf(page).first()).toBeVisible();
      await note(`after coming back the ${time} time`);
    }

    mkdirSync('test-results', { recursive: true });
    writeFileSync(`test-results/measurement-${name}.json`, JSON.stringify(values, null, 2));
    expect(values).toHaveLength(8);
    for (const value of values) expect(value.heapBytes).toBeGreaterThan(0);
  });
}
