import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit } from './cockpitAnswers';
import { moduleIds, serveTheModules } from './modulesServed';

const aCase = (id: string, extra: object = {}) => ({
  id,
  createdAt: '2026-01-01T08:00:00Z',
  updatedAt: '2026-01-01T08:00:00Z',
  workflowModuleId: 'react-module',
  bpmnProcessId: 'TaxiRide',
  businessId: `C-${id}`,
  title: { en: `Ride ${id}` },
  note: `Note ${id}`,
  uiUri: '/case',
  uiUriType: 'ES_MODULES',
  workflowModuleUri: '/wm/react-module',
  accessibleToUsers: ['clara.clerk'],
  accessibleToGroups: ['clerks'],
  details: { pickUp: `Pick-up ${id}` },
  ...extra,
});

type Asked = { mode?: string; pageSize?: number }[];

// The cases the cockpit answers: the list holds the ended ones apart, as the mode asks.
const answerCases = async (page: Page, cases: object[]): Promise<Asked> => {
  const asked: Asked = [];
  await answerTheCockpit(page, []);
  await serveTheModules(page, moduleIds);
  await page.route(/\/gui\/api\/v1\/workflow(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const request = route.request().postDataJSON() as { mode?: string; pageSize?: number };
    asked.push(request);
    const shown = cases.filter((one) => !!(one as { endedAt?: string }).endedAt === (request.mode === 'Done'));
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: shown.length, totalPages: 1 }, workflows: shown } });
  });
  return asked;
};

const rows = (page: Page) => page.getByTestId('task-row');
const headings = async (page: Page) => (await page.getByTestId('task-header').locator('th').allInnerTexts()).map((text) => text.trim());

const ended = { endedAt: '2026-01-02T08:00:00Z', endReason: 'COMPLETED' };

test('NAV-003 there is exactly one case list, in the menu and at /workflows', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('menu').locator('[data-menu-part="cases"]')).toHaveCount(1);
  await expect(page.getByTestId('menu').locator('[data-menu-part^="case"]')).toHaveCount(1);
});

test('WL-001 the case list offers In progress and Done and starts on In progress', async ({ page }) => {
  const asked = await answerCases(page, [aCase('a'), aCase('b', ended)]);
  await page.goto('/workflows');
  const buttons = page.getByTestId('status-line').getByRole('group').getByRole('button');
  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toContainText('In progress');
  await expect(buttons.nth(1)).toContainText('Done');
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(1);
  expect(asked[0].mode).toBe('InProgress');
  await buttons.nth(1).click();
  await expect(rows(page).first()).toContainText('Ride b');
  expect(asked.at(-1)?.mode).toBe('Done');
});

test('WL-002 the fixed columns are those of the interview in its order, the ended one only where cases have ended', async ({ page }) => {
  await answerCases(page, [aCase('a'), aCase('b', ended)]);
  await page.route('**/wm/react-module/entries/WorkflowList-*.js*', (route) =>
    route.fulfill({ body: 'export const workflowListColumns = () => [];', contentType: 'text/javascript' }));
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  expect(await headings(page)).toEqual(['', 'Business ID', 'Title', 'Notes', 'Created']);
  await page.getByTestId('status-line').getByRole('button', { name: /Done/ }).click();
  await expect(rows(page).first()).toContainText('Ride b');
  expect(await headings(page)).toEqual(['', 'Business ID', 'Title', 'Notes', 'Created', 'Ended']);
  const cells = rows(page).first().locator('td');
  await expect(cells.nth(1)).toHaveText('C-b');
  await expect(cells.nth(2)).toHaveText('Ride b');
  await expect(cells.nth(3)).toHaveText('Note b');
});

test('WL-003 modules add their own case columns after the fixed ones', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.route('**/wm/react-module/entries/WorkflowList-*.js*', (route) =>
    route.fulfill({ body: `export const workflowListColumns = () => [{ title: { en: 'Pick-up' }, path: 'details.pickUp' }];`, contentType: 'text/javascript' }));
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('th[data-module-column="details.pickUp"]')).toHaveText('Pick-up');
  expect((await headings(page)).at(-1)).toBe('Pick-up');
  await expect(rows(page).first().locator('td[data-module-column="details.pickUp"]')).toHaveText('Pick-up a');
});

test('WL-004 a case row has no read marker, whether or not the case has a read field', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).not.toHaveClass(/unread/);
  expect(await rows(page).first().evaluate((row) => getComputedStyle(row).fontWeight)).not.toBe('700');
});

test('WL-005 the lists of users and groups who may see a case are not columns', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('[data-column="accessibleToUsers"], [data-column="accessibleToGroups"]')).toHaveCount(0);
  await expect(rows(page).first()).not.toContainText('clerks');
  await expect(rows(page).first()).not.toContainText('clara.clerk');
});

const rowOfCase = (page: Page, title: string) => rows(page).filter({ hasText: title });

test('WL-006 the title is a real link to the case page in the same tab, and open in new tab works on it', async ({ page, context }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  const link = rowOfCase(page, 'Ride a').getByRole('link', { name: 'Ride a' });
  await expect(link).toHaveAttribute('href', '/workflows/a');
  await expect(link).not.toHaveAttribute('target', '_blank');
  const [other] = await Promise.all([context.waitForEvent('page'), link.click({ modifiers: ['ControlOrMeta'] })]);
  await other.waitForURL(/\/workflows\/a$/);
  await other.close();
  await link.click();
  await expect(page).toHaveURL(/\/workflows\/a$/);
});

test('WL-007 a case row looks as its state says, by the rules of a task row', async ({ page }) => {
  const at = '2026-01-02T09:00:00Z';
  await answerCases(page, [
    aCase('active'),
    aCase('suspended', { suspendedAt: at }),
    aCase('completed', { endedAt: at, endReason: 'COMPLETED' }),
    aCase('cancelled', { endedAt: at, endReason: 'CANCELLED' }),
    aCase('suspendedThenCancelled', { endedAt: at, endReason: 'CANCELLED', suspendedAt: at }),
  ]);
  const look = (title: string) => rowOfCase(page, title).evaluate((row) => {
    const style = getComputedStyle(row);
    const title = getComputedStyle(row.querySelector('[data-column="title"] a')!);
    const other = getComputedStyle(row.querySelector('[data-column="businessId"]')!);
    return {
      grey: style.backgroundColor !== 'rgba(0, 0, 0, 0)',
      lighter: Number(style.opacity) < 1 || Number(other.opacity) < 1 || Number(title.opacity) < 1,
      titleStruck: title.textDecorationLine.includes('line-through'),
      otherStruck: other.textDecorationLine.includes('line-through'),
    };
  });
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(2);
  expect(await look('Ride active')).toEqual({ grey: false, lighter: false, titleStruck: false, otherStruck: false });
  expect(await look('Ride suspended')).toEqual({ grey: false, lighter: true, titleStruck: false, otherStruck: false });
  await page.getByTestId('status-line').getByRole('button', { name: /Done/ }).click();
  await expect(rows(page)).toHaveCount(3);
  expect(await look('Ride completed')).toEqual({ grey: true, lighter: false, titleStruck: false, otherStruck: false });
  expect(await look('Ride cancelled')).toEqual({ grey: true, lighter: false, titleStruck: true, otherStruck: false });
  expect(await look('Ride suspendedThenCancelled')).toEqual({ grey: true, lighter: false, titleStruck: true, otherStruck: false });
});

type Change = { method: string; path: string; body: unknown };

const recordChanges = async (page: Page): Promise<Change[]> => {
  const changes: Change[] = [];
  await page.route(/\/gui\/api\/v1\/workflow\/.+/, (route) => {
    const request = route.request();
    if (request.method() !== 'PATCH') return route.fallback();
    changes.push({ method: request.method(), path: new URL(request.url()).pathname.replace('/gui/api/v1', ''), body: request.postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  return changes;
};

test('WL-008 a note is written per row and for all selected cases at once', async ({ page }) => {
  await answerCases(page, [aCase('a'), aCase('b')]);
  const changes = await recordChanges(page);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(2);

  const cell = rowOfCase(page, 'Ride a').locator('[data-column="note"]');
  await cell.click();
  await cell.getByRole('textbox').fill('call back');
  await cell.getByRole('textbox').press('Enter');
  await expect.poll(() => changes).toEqual([{ method: 'PATCH', path: '/workflow/a/note', body: { text: 'call back' } }]);
  await expect(cell).toHaveText('call back');

  await rowOfCase(page, 'Ride a').getByRole('checkbox').check();
  await rowOfCase(page, 'Ride b').getByRole('checkbox').check();
  await page.getByTestId('task-toolbar').getByRole('button', { name: 'Note', exact: true }).click();
  const details = page.getByTestId('note-details');
  await details.getByRole('textbox').fill('all done');
  await details.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toEqual({ method: 'PATCH', path: '/workflow/note', body: { workflowIds: ['a', 'b'], text: 'all done' } });
  await expect(rowOfCase(page, 'Ride b').locator('[data-column="note"]')).toHaveText('all done');
});

test('WL-009 the case list starts on the primary filter of the interview, In progress', async ({ page }) => {
  const asked = await answerCases(page, [aCase('a'), aCase('b', ended)]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  expect(asked[0].mode).toBe('InProgress');
  await expect(page.getByTestId('status-line').getByRole('button', { name: /In progress/ })).toHaveAttribute('aria-pressed', 'true');
});

test('WL-010 the case list has a selection column because cases take a note, and offers no read function', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().locator('td[data-column="id"]').getByRole('checkbox')).toHaveCount(1);
  const tools = page.getByTestId('task-toolbar').getByRole('button');
  await expect(tools.filter({ hasText: /read/i })).toHaveCount(0);
  await expect(tools.filter({ hasText: 'Note' })).toHaveCount(1);
  await expect(tools.filter({ hasText: /Claim|Propose|Follow/ })).toHaveCount(0);
});

test('WL-012 the status line of the case list shows the legend of new, changed and removed rows and of the looks of a case', async ({ page }) => {
  await answerCases(page, [aCase('a')]);
  await page.goto('/workflows');
  const legend = page.getByTestId('status-line').getByTestId('legend');
  await expect(legend.getByTestId('legend-entry')).toHaveText(['New', 'Changed', 'Removed', 'Completed', 'Cancelled', 'Suspended']);
});

test('WL-013 the ended column shows for the filter Done only, and so for none of the open looks', async ({ page }) => {
  await answerCases(page, [aCase('a'), aCase('b', ended)]);
  await page.goto('/workflows');
  await expect(rows(page)).toHaveCount(1);
  expect(await headings(page)).not.toContain('Ended');
  await page.getByTestId('status-line').getByRole('button', { name: /Done/ }).click();
  await expect(rows(page).first()).toContainText('Ride b');
  expect(await headings(page)).toContain('Ended');
  await expect(rows(page).first().locator('td[data-column="endedAt"]')).not.toBeEmpty();
  await page.getByTestId('status-line').getByRole('button', { name: /In progress/ }).click();
  await expect(rows(page).first()).toContainText('Ride a');
  expect(await headings(page)).not.toContain('Ended');
  await expect(page.locator('td[data-column="endedAt"]')).toHaveCount(0);
});

test('WL-014 the case list is the list component of the tasks: one component, with search, sorting and a window of rows', async ({ page }) => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const sources = readdirSync('packages/ui/src');
  expect(sources.filter((name) => /case|workflow/i.test(name) && /list/i.test(name))).toEqual([]);
  const router = readFileSync('packages/ui/src/router.ts', 'utf8');
  expect(router).toMatch(/path: '\/workflows', component: TaskList, props: \{ screen: 'cases' \}/);

  const asked: { searchQueries?: unknown[]; sort?: string; sortAscending?: boolean; pageNumber: number; pageSize: number }[] = [];
  await answerTheCockpit(page, []);
  await serveTheModules(page, moduleIds);
  await page.route(/\/gui\/api\/v1\/workflow(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const request = route.request().postDataJSON() as (typeof asked)[number];
    asked.push(request);
    const first = request.pageNumber * request.pageSize;
    const shown = Array.from({ length: Math.max(0, Math.min(request.pageSize, 500 - first)) }, (_, index) => aCase(`${request.sort === 'businessId' ? 'sorted' : 'c'}${first + index}`));
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: request.pageNumber, size: request.pageSize, totalElements: 500, totalPages: 25 }, workflows: shown } });
  });
  await page.goto('/workflows');
  await expect(rows(page).first()).toBeVisible();

  const search = page.getByTestId('task-toolbar').getByRole('textbox', { name: 'Search' });
  await search.fill('Meier');
  await search.press('Enter');
  await expect.poll(() => asked.at(-1)?.searchQueries).toEqual([{ query: 'Meier', caseInsensitive: true }]);
  await page.getByTestId('task-toolbar').getByRole('button', { name: 'Clear' }).click();
  await expect.poll(() => asked.at(-1)?.searchQueries ?? []).toEqual([]);

  await page.locator('th[data-column="businessId"]').getByRole('button', { name: 'Business ID', exact: true }).click();
  await expect.poll(() => asked.at(-1)?.sort).toBe('businessId');
  // A sorted list starts at its top again, so the test scrolls only once the sorted rows are there.
  await expect(rows(page).first()).toContainText('sorted0');

  await page.locator('.v-table__wrapper').evaluate((wrapper) => { wrapper.scrollTop = 400 * 48; });
  await expect.poll(() => asked.some((one) => one.pageNumber >= 19)).toBe(true);
  expect(asked.every((one) => one.pageSize === 20)).toBe(true);
  expect(await rows(page).count()).toBeLessThan(100);
});
