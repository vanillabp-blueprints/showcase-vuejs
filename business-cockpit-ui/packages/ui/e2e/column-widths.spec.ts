import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowsOf, task } from './cockpitAnswers';
import { moduleIds, serveTheModules } from './modulesServed';

const taxi = (id: string, details: object = {}) => task(id, { workflowModuleId: 'react-module', bpmnProcessId: 'TaxiRide', details });
const longValue = 'A pick-up address which is far longer than the column holds, so that the cell has to cut it';

const headerCell = (page: Page, path: string) => page.locator(`[data-testid="task-header"] th[data-column="${path}"], [data-testid="task-header"] th[data-module-column="${path}"]`);
const edgeOf = (page: Page, path: string) => headerCell(page, path).locator('.column-edge');
const widthOf = async (page: Page, path: string) => (await headerCell(page, path).boundingBox())!.width;

const settingsWritten: Record<string, unknown> = {};

const openTheCockpit = async (page: Page, tasks: object[], settingsRead: Record<string, unknown> = {}) => {
  await answerTheCockpit(page, tasks);
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => {
    const key = decodeURIComponent(route.request().url().split('/').pop()!);
    if (route.request().method() === 'PUT') {
      settingsWritten[key] = route.request().postDataJSON();
      return route.fulfill({ status: 204 });
    }
    return key in settingsRead ? route.fulfill({ json: settingsRead[key] }) : route.fulfill({ status: 404 });
  });
  await serveTheModules(page, moduleIds);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(tasks.length);
};

const dragEdge = async (page: Page, path: string, by: number) => {
  const box = (await edgeOf(page, path).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by / 2, y, { steps: 3 });
  await page.mouse.move(x + by, y, { steps: 3 });
  await page.mouse.up();
};

test('COL-022 a fixed column and a resizeable module column are resized by their right edge, and the width is kept per list and path', async ({ page }) => {
  await openTheCockpit(page, [taxi('a', { pickUp: 'Station' })]);
  await expect(headerCell(page, 'details.pickUp')).toBeVisible();

  const before = await widthOf(page, 'title');
  await dragEdge(page, 'title', 60);
  expect(await widthOf(page, 'title')).toBeCloseTo(before + 60, -1);
  await expect.poll(() => settingsWritten['bc:columns:all-tasks:width:title']).toBeCloseTo(before + 60, -1);

  const beforeModule = await widthOf(page, 'details.pickUp');
  await dragEdge(page, 'details.pickUp', -30);
  expect(await widthOf(page, 'details.pickUp')).toBeCloseTo(beforeModule - 30, -1);
  await expect.poll(() => settingsWritten['bc:columns:all-tasks:width:details:pickUp']).toBeCloseTo(beforeModule - 30, -1);
  const kept = Math.round(Number(settingsWritten['bc:columns:all-tasks:width:title']));

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await openTheCockpit(page, [taxi('a', { pickUp: 'Station' })], { 'bc:columns:all-tasks:width:title': kept });
  expect(await widthOf(page, 'title')).toBeCloseTo(kept, -1);
  expect(await widthOf(page, 'businessId')).not.toBeCloseTo(kept, -1);
});

test('COL-022 the checkbox and the candidates have no edge to drag', async ({ page }) => {
  await openTheCockpit(page, [taxi('a')]);
  await expect(edgeOf(page, 'title')).toHaveCount(1);
  await expect(edgeOf(page, 'id')).toHaveCount(0);
  await expect(edgeOf(page, 'candidateUsers')).toHaveCount(0);
});

test('COL-023 a value longer than its column is cut with an ellipsis, and the cell shows the full value on mouse-over', async ({ page }) => {
  await openTheCockpit(page, [taxi('a', { pickUp: longValue })]);
  const cell = rowsOf(page).first().locator('td[data-module-column="details.pickUp"]');
  await expect(cell).toContainText('A pick-up address');

  const style = await cell.evaluate((element) => {
    const look = getComputedStyle(element);
    return { overflow: look.overflow, whiteSpace: look.whiteSpace, ellipsis: look.textOverflow, fits: element.scrollWidth > element.clientWidth };
  });
  expect(style).toEqual({ overflow: 'hidden', whiteSpace: 'nowrap', ellipsis: 'ellipsis', fits: true });
  await cell.hover();
  await expect(cell).toHaveAttribute('title', longValue);
});

test('COL-023 a fixed column cuts its value too, and the title cell shows it in full on mouse-over', async ({ page }) => {
  const title = 'x'.repeat(200);
  await openTheCockpit(page, [{ ...taxi('a'), title: { en: title } }]);
  const cell = rowsOf(page).first().locator('td[data-column="title"]');
  expect(await cell.evaluate((element) => getComputedStyle(element).textOverflow)).toBe('ellipsis');
  await cell.hover();
  await expect(cell).toHaveAttribute('title', title);
});
