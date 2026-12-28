import { type Page, type Request } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowsOf, task } from './cockpitAnswers';
import { moduleIds, serveTheModules } from './modulesServed';
import { scrollToRow } from './pagesAnswered';

const taxi = (id: string, details: object = {}) => task(id, { workflowModuleId: 'react-module', bpmnProcessId: 'TaxiRide', details });
const loan = (id: string, details: object = {}) => task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', details });
const onboarding = (id: string, details: object = {}) => task(id, { workflowModuleId: 'angular-module', bpmnProcessId: 'Onboarding', details });

// `changeModules` runs after the modules are served, so its routes win over theirs.
const openTheCockpit = async (page: Page, tasks: object[], changeModules: () => Promise<void> = async () => undefined) => {
  await answerTheCockpit(page, tasks);
  await serveTheModules(page, moduleIds);
  await changeModules();
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(tasks.length);
};

const headerOf = (page: Page) => page.getByTestId('task-header').locator('th');
const headings = async (page: Page) => (await headerOf(page).allInnerTexts()).map((text) => text.trim());
const moduleCell = (page: Page, row: number, path: string) => rowsOf(page).nth(row).locator(`td[data-module-column="${path}"]`);

const answerUserTaskListWith = (page: Page, moduleId: string, columns: string) =>
  page.route(`**/wm/${moduleId}/entries/UserTaskList-*.js*`, (route) =>
    route.fulfill({ body: `export const userTaskListColumns = () => ${columns};`, contentType: 'text/javascript' }));

// A list of 200 rows: the first 60 of the react module, the last 60 of the vue module, the rows between them of the angular module.
const answerTwoHundredRows = async (page: Page) => {
  await answerTheCockpit(page, []);
  await serveTheModules(page, moduleIds);
  await answerRowsOf(page, 200, (index) => (index < 60 ? taxi(`t${index}`) : index >= 140 ? loan(`t${index}`) : onboarding(`t${index}`)));
};
const answerRowsOf = async (page: Page, total: number, rowAt: (index: number) => object) => {
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const asked = route.request().postDataJSON() as { pageNumber: number; pageSize: number };
    const first = asked.pageNumber * asked.pageSize;
    const userTasks = Array.from({ length: Math.max(0, Math.min(asked.pageSize, total - first)) }, (_, index) => rowAt(first + index));
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: asked.pageNumber, size: asked.pageSize, totalElements: total, totalPages: Math.ceil(total / asked.pageSize) }, userTasks } });
  });
};

test('COL-001 the columns follow the loaded window: they come and go with the kinds of rows in it', async ({ page }) => {
  await answerTwoHundredRows(page);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(0);
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(0);

  await scrollToRow(page, 100);
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(0);

  await scrollToRow(page, 190);
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(0);

  await scrollToRow(page, 0);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(0);
});

test('COL-001 a column whose last row is gone goes when the user acknowledges the changes', async ({ page }) => {
  const tasks = [taxi('a'), loan('b')];
  await openTheCockpit(page, tasks);
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(1);
  tasks.pop();
  await page.getByTestId('acknowledge').click();
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(0);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
});

const isPageOfTasks = (request: Request) => /\/gui\/api\/v1\/usertask(\?.*)?$/.test(request.url()) && request.method() === 'POST';

test('SRCH-011 a list which is sorted and loaded again at once asks no page without the timestamp of its first answer', async ({ page }) => {
  await answerTwoHundredRows(page);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  // the other pages of the first window are there as well, so nothing else is asked for
  await expect(page.getByTestId('loading-sign')).toHaveCount(0);

  const hasTimestamp: boolean[] = [];
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, async (route) => {
    if (!isPageOfTasks(route.request())) return route.fallback();
    hasTimestamp.push(new URL(route.request().url()).searchParams.has('initialTimestamp'));
    // the answer to the sort comes while the reload still waits for its own
    await new Promise((later) => setTimeout(later, hasTimestamp.length === 1 ? 800 : 1500));
    return route.fallback();
  });
  await page.getByTestId('task-header').locator('.sort-button').first().click();
  await expect.poll(() => hasTimestamp.length, { intervals: [20] }).toBe(1);
  await page.getByTestId('acknowledge').click();
  await expect.poll(() => hasTimestamp.length).toBeGreaterThan(2);
  // one first request of the sort and one of the reload
  expect(hasTimestamp.filter((has) => !has)).toHaveLength(2);
});

test('COL-001 a new sort starts with the columns of its own rows', async ({ page }) => {
  await answerTwoHundredRows(page);
  await page.goto('/tasks');
  await scrollToRow(page, 100);
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(1);

  await page.getByTestId('task-header').locator('.sort-button').first().click();
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(0);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
});

// Every place a column had in a frame in which the user could see a row.
const watchThePlacesOfTheColumns = (page: Page, now = false) => (now ? page.evaluate(collectThePlaces) : page.addInitScript(collectThePlaces));
const collectThePlaces = () => {
  const seen: string[] = [];
  Object.assign(window, { placesSeen: seen });
  const look = () => {
    const row = document.querySelector('[data-testid="task-row"]');
    if (row && getComputedStyle(row).visibility === 'visible') {
      const places = [...document.querySelectorAll('[data-testid="task-header"] th')].map((cell) => Math.round(cell.getBoundingClientRect().x)).join(' ');
      if (seen.at(-1) !== places) seen.push(places);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
const placesSeen = (page: Page) => page.evaluate(() => (window as unknown as { placesSeen: string[] }).placesSeen);
const answerTheModulesAfter = (page: Page, milliseconds: number) => page.route('**/wm/**', async (route) => {
  await new Promise((later) => setTimeout(later, milliseconds));
  await route.fallback();
});

test('COL-024 no column moves after the first row shows, though the modules answer late and the second page brings another kind', async ({ page }) => {
  await watchThePlacesOfTheColumns(page);
  await answerTheCockpit(page, []);
  await serveTheModules(page, moduleIds);
  await answerTheModulesAfter(page, 100);
  await answerRowsOf(page, 200, (index) => (index < 20 ? taxi(`t${index}`) : onboarding(`t${index}`)));
  await page.goto('/tasks');
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await placesSeen(page)).toHaveLength(1);
});

test('COL-024 the rows of a new sort show together with their columns, and the old header stays before that', async ({ page }) => {
  await answerTwoHundredRows(page);
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await answerRowsOf(page, 200, (index) => loan(`s${index}`));
  await answerTheModulesAfter(page, 100);
  await watchThePlacesOfTheColumns(page, true);
  await page.getByTestId('task-header').locator('.sort-button').first().click();

  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
  await expect(rowsOf(page).first()).toBeVisible();
  await expect(headerOf(page).filter({ hasText: 'Amount' })).toHaveCount(1);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(0);
  await page.waitForTimeout(500);
  // the places before the click and those of the new rows
  expect(await placesSeen(page)).toHaveLength(2);
});

test('COL-026 a jump to another kind of rows changes the columns in one step, though pages and modules answer late', async ({ page }) => {
  await answerTwoHundredRows(page);
  await answerTheModulesAfter(page, 100);
  await page.goto('/tasks');
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toBeVisible();
  await page.waitForTimeout(500);
  await watchThePlacesOfTheColumns(page, true);
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, async (route) => {
    await new Promise((later) => setTimeout(later, 150));
    await route.fallback();
  });

  await scrollToRow(page, 100);
  await expect(headerOf(page).filter({ hasText: 'Employee' })).toHaveCount(1);
  await page.waitForTimeout(500);
  expect(await placesSeen(page)).toHaveLength(2);
});

test('COL-025 no column changes its width while the user scrolls through rows with short and long texts', async ({ page }) => {
  const names = ['Anna Li', 'Maximiliane Oberhuber-Schmidt', 'Jo Day'];
  await answerTheCockpit(page, []);
  await serveTheModules(page, moduleIds);
  await answerRowsOf(page, 400, (index) => ({ ...taxi(`t${index}`, { pickUp: names[index % 3] }), title: { en: names[Math.floor(index / 5) % 3] } }));
  await page.goto('/tasks');
  await expect(rowsOf(page).first()).toBeVisible();
  await page.waitForTimeout(500);
  await watchThePlacesOfTheColumns(page, true);
  for (const row of [100, 250, 30]) {
    await scrollToRow(page, row);
    await page.waitForTimeout(600);
  }
  expect(await placesSeen(page)).toHaveLength(1);
});

test('COL-024 no column moves when the module of the rows is not registered', async ({ page }) => {
  await watchThePlacesOfTheColumns(page);
  await answerTheCockpit(page, [task('t1'), task('t2')]);
  await serveTheModules(page, moduleIds);
  // the server says a moment after the rows are there that it does not know the module
  await page.route('**/gui/api/v1/workflow-module/*', async (route) => {
    await new Promise((later) => setTimeout(later, 100));
    await route.fallback();
  });
  await page.goto('/tasks');
  await expect(page.getByTestId('part-note').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await placesSeen(page)).toHaveLength(1);
});

test('COL-024 a module which does not answer holds the list back for a second and no longer', async ({ page }) => {
  await answerTheCockpit(page, [taxi('t1')]);
  await serveTheModules(page, moduleIds);
  await page.route('**/wm/**', () => undefined);
  await page.goto('/tasks');
  await expect(page.getByTestId('loading-sign')).toBeVisible();
  await expect(rowsOf(page).first()).toBeVisible({ timeout: 3000 });
  await expect(page.getByTestId('loading-sign')).toHaveCount(0);
});

test('COL-003 a path shared by rows and modules appears once, with the title of the first row of the window that has it', async ({ page }) => {
  await openTheCockpit(page, [loan('a'), taxi('b'), taxi('c')], () =>
    answerUserTaskListWith(page, 'vue-module', `[{ title: { en: 'Pick-up (vue)' }, path: 'details.pickUp', priority: 5 }]`));

  const shared = headerOf(page).filter({ hasText: /^Pick-up/ });
  await expect(shared).toHaveCount(1);
  await expect(shared).toHaveText('Pick-up (vue)');
  expect(await headings(page)).not.toContain('Pick-up');
  // The row of the second module fills the cell of the column it shares.
  await taxiRowsShowPickUp(page);
});

const taxiRowsShowPickUp = async (page: Page) => {
  await expect(moduleCell(page, 1, 'details.pickUp')).toBeVisible();
  await expect(moduleCell(page, 2, 'details.pickUp')).toBeVisible();
};

test('COL-004 module columns stand after the last fixed column by priority, and show: false draws none', async ({ page }) => {
  await openTheCockpit(page, [loan('a'), taxi('b')], () =>
    answerUserTaskListWith(page, 'vue-module', `[
      { title: { en: 'Last' }, path: 'details.last', priority: 30 },
      { title: { en: 'Hidden' }, path: 'details.hidden', priority: 1, show: false },
      { title: { en: 'First' }, path: 'details.first', priority: 2 }]`));

  await expect(headerOf(page).filter({ hasText: 'Risk' })).toHaveCount(1);
  const all = await headings(page);
  expect(all.slice(-4)).toEqual(['First', 'Pick-up', 'Risk', 'Last']);
  expect(all).not.toContain('Hidden');
  await expect(page.locator('[data-module-column="details.hidden"]')).toHaveCount(0);
  expect(all.indexOf('First')).toBe(all.indexOf('Notes') + 1);
});

test('COL-005 a module whose list part fails to load leaves the rows with their fixed columns and a note in its cells', async ({ page }) => {
  await openTheCockpit(page, [taxi('a'), loan('b', { amount: 5 })], () =>
    page.route('**/wm/react-module/entries/UserTaskList-*.js*', (route) => route.abort()));

  const failing = rowsOf(page).nth(0);
  await expect(failing.getByRole('link', { name: 'Check a' })).toBeVisible();
  await expect(failing.getByTestId('part-note')).toBeVisible();
  await expect(rowsOf(page).nth(1).getByTestId('part-note')).toHaveCount(0);
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText('5');
});

test('COL-006 a value cell is localised, text left-aligned, other values right-aligned, decimals aligned at the decimal mark', async ({ page }) => {
  await openTheCockpit(page, [
    loan('a', { amount: 1234.5 }),
    loan('b', { amount: 7 }),
    loan('c', { amount: 7.25 }),
    loan('d', { amount: 'about ten' }),
  ]);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('1,234.5');
  const alignOf = (row: number) => moduleCell(page, row, 'details.amount').evaluate((cell) => getComputedStyle(cell).textAlign);
  expect(await alignOf(0)).toBe('right');
  expect(await alignOf(3)).toBe('left');

  const markX = (row: number) => moduleCell(page, row, 'details.amount').locator('.fraction').evaluate((fraction) => fraction.getBoundingClientRect().left);
  const [first, second, third] = [await markX(0), await markX(1), await markX(2)];
  expect(second).toBe(first);
  expect(third).toBe(first);

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('1.234,5');
});

test('COL-007 a boolean value cell shows Yes or No in the language of the user', async ({ page }) => {
  await openTheCockpit(page, [loan('a', { amount: true }), loan('b', { amount: false })]);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('Yes');
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText('No');
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('Ja');
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText('Nein');
});

const typedColumn = (type: string, path = 'details.amount') => `[{ title: { en: 'Typed' }, path: '${path}', type: '${type}' }]`;
const openWithType = (page: Page, type: string, values: unknown[]) =>
  openTheCockpit(page, values.map((value, index) => loan(`t${index}`, { amount: value })), () => answerUserTaskListWith(page, 'vue-module', typedColumn(type)));
const switchToGerman = async (page: Page) => {
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
};
const hoverOf = (page: Page, row: number) => moduleCell(page, row, 'details.amount').locator('[title]').first().getAttribute('title');

test('COL-008 an i18n cell shows the text in the language of the user interface, or in the default language if missing', async ({ page }) => {
  await openWithType(page, 'i18n', [{ en: 'Hello', de: 'Hallo' }, { en: 'Only English' }]);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('Hello');
  await switchToGerman(page);
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('Hallo');
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText('Only English');
});

test('COL-009 a person cell shows displayShort, else email, else id, and on mouse-over display, id and email', async ({ page }) => {
  await openWithType(page, 'person', [
    { id: 'u1', display: 'Ada Lovelace', displayShort: 'Ada', email: 'ada@example.org' },
    { id: 'u2', email: 'bob@example.org' },
    { id: 'u3' },
  ]);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('Ada');
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText('bob@example.org');
  await expect(moduleCell(page, 2, 'details.amount')).toHaveText('u3');
  expect(await hoverOf(page, 0)).toBe('Ada Lovelace\n\nu1\nada@example.org');
});

test('COL-010 a date cell shows the localised date', async ({ page }) => {
  await openWithType(page, 'date', ['2026-01-02']);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('1/2/2026');
  await switchToGerman(page);
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('2.1.2026');
});

test('COL-011 a date-time cell shows the date, a space and hour and minute, never a T, and the seconds on mouse-over', async ({ page }) => {
  await openWithType(page, 'date-time', ['2026-01-02T14:05:09Z']);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText(/^1\/2\/2026 2:05\sPM$/);
  expect(await hoverOf(page, 0)).toMatch(/^1\/2\/2026 2:05:09\sPM$/);
  await switchToGerman(page);
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('2.1.2026 14:05');
  expect(await hoverOf(page, 0)).toBe('2.1.2026 14:05:09');
});

test('COL-012 a time cell shows hour and minute, and the seconds on mouse-over if present', async ({ page }) => {
  await openWithType(page, 'time', ['14:05:09', '08:30']);

  await expect(moduleCell(page, 0, 'details.amount')).toHaveText(/^2:05\sPM$/);
  expect(await hoverOf(page, 0)).toMatch(/^2:05:09\sPM$/);
  await expect(moduleCell(page, 1, 'details.amount')).toHaveText(/^8:30\sAM$/);
  await expect(moduleCell(page, 1, 'details.amount').locator('[title]')).toHaveCount(0);
  await switchToGerman(page);
  await expect(moduleCell(page, 0, 'details.amount')).toHaveText('14:05');
});

test('COL-013 a cell whose value is an object shows a short note, not [object Object]', async ({ page }) => {
  await openWithType(page, 'value', [{ nested: 1 }]);

  const cell = moduleCell(page, 0, 'details.amount');
  await expect(cell).not.toHaveText(/object Object/);
  await expect(cell).toHaveText('This column needs a type.');
  await switchToGerman(page);
  await expect(cell).toHaveText('Diese Spalte braucht einen Typ.');
});

test('COL-016 the column function of a module is called for every loaded row, with that row', async ({ page }) => {
  await openTheCockpit(page, [taxi('a'), taxi('b'), taxi('c')], () =>
    page.route('**/wm/react-module/entries/UserTaskList-*.js*', (route) =>
      route.fulfill({
        body: `export const userTaskListColumns = (row) => {
          (window.rowsListed ??= []).push(row);
          return [{ title: { en: 'Pick-up' }, path: 'details.pickUp' }];
        };`,
        contentType: 'text/javascript',
      })));

  await expect.poll(() => page.evaluate(() => (window as unknown as { rowsListed?: { id: string }[] }).rowsListed?.map((row) => row.id).sort())).toEqual(['a', 'b', 'c']);
  const first = await page.evaluate(() => (window as unknown as { rowsListed: { id: string; title: object }[] }).rowsListed.find((row) => row.id === 'a'));
  expect(first?.title).toEqual({ en: 'Check a' });
});

test('COL-020 only the modules of loaded rows are asked for their list part, and a part is loaded once per build', async ({ page }) => {
  await answerTheCockpit(page, [taxi('a'), taxi('b'), taxi('c')]);
  const served = await serveTheModules(page, moduleIds);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(3);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);

  const listParts = () => served.asked.filter((path) => /UserTaskList-/.test(path));
  expect(listParts().filter((path) => path.startsWith('react-module/'))).toHaveLength(1);
  expect(listParts().filter((path) => !path.startsWith('react-module/'))).toEqual([]);

  await page.getByRole('button', { name: /search|reset/i }).first().isVisible();
  await page.reload();
  await expect(rowsOf(page)).toHaveCount(3);
  await expect(headerOf(page).filter({ hasText: 'Pick-up' })).toHaveCount(1);
  expect(listParts().filter((path) => path.startsWith('react-module/'))).toHaveLength(2);
});
