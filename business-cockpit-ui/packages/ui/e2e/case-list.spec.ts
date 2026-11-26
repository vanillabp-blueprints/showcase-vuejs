import { expect, test, type Page } from '@playwright/test';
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
