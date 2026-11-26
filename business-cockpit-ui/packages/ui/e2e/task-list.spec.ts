import { expect, test, type Page } from '@playwright/test';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', displayShort: 'C. Clerk', email: 'clara@acme.test', groups: [] };
const berta = { id: 'berta.boss', display: 'Berta Boss', displayShort: 'B. Boss', email: 'berta@acme.test' };

const task = (id: string, extra: object = {}) => ({
  id,
  createdAt: '2026-01-01T08:00:00Z',
  updatedAt: '2026-01-01T08:00:00Z',
  workflowModuleId: 'orders',
  bpmnProcessId: 'order',
  workflowTitle: { en: 'Order' },
  businessId: `B-${id}`,
  title: { en: `Check ${id}` },
  taskDefinition: 'check',
  uiUri: '/form',
  uiUriType: 'ES_MODULES',
  workflowModuleUri: '/wm/orders',
  ...extra,
});

const firstPage = { number: 0, size: 20, totalElements: 2, totalPages: 1 };

type Requests = { all: unknown[]; mine: unknown[] };

const answerTheCockpit = async (page: Page, allTasks: object[], myTasks: object[]) => {
  const requests: Requests = { all: [], mine: [] };
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0' } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/**/count', (route) => {
    const { filters } = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: filters.map(({ key }) => ({ key, count: 1 })) } });
  });
  await page.route('**/gui/api/v1/updates', () => undefined);
  await page.route('**/gui/api/v1/usertask', (route) => {
    requests.all.push(route.request().postDataJSON());
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: firstPage, userTasks: allTasks } });
  });
  await page.route('**/gui/api/v1/current-user/usertask', (route) => {
    requests.mine.push(route.request().postDataJSON());
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: firstPage, userTasks: myTasks } });
  });
  return requests;
};

const rowsOf = (page: Page) => page.getByTestId('task-row');

test('NAV-001 /tasks shows the user tasks the server answers for all tasks', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1'), task('t2')], [task('t9')]);
  await page.goto('/tasks');

  await expect(rowsOf(page)).toHaveCount(2);
  await expect(rowsOf(page).first()).toContainText('Check t1');
  expect(requests.mine).toEqual([]);
  expect(requests.all).toEqual([expect.objectContaining({ pageNumber: 0, pageSize: 20, mode: 'OpenTasksWithoutFollowUp' })]);
});

test('NAV-002 /my-tasks shows the user tasks the server answers for the current user', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1'), task('t2')], [task('t9', { assignee: clara })]);
  await page.goto('/my-tasks');

  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowsOf(page).first()).toContainText('Check t9');
  expect(requests.all).toEqual([]);
  expect(requests.mine).toHaveLength(1);
});

test('TL-008 the fixed columns are the ones of the interview in its order', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  // follow-up and ended show only for the primary filters which have such tasks
  const columns = await page.locator('[data-testid="task-header"] [data-column]').evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute('data-column')));
  expect(columns).toEqual(['id', 'businessId', 'workflowTitle', 'title', 'dueDate', 'assignee', 'candidateUsers', 'note']);
  await expect(page.getByTestId('task-header')).toContainText('Business ID');
  await expect(page.getByTestId('task-header')).toContainText('Title');
});

test('TL-012 the title is a real link to the task page which opens in a tab of its own', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');

  const link = rowsOf(page).first().getByRole('link', { name: 'Check t1' });
  await expect(link).toHaveAttribute('href', '/tasks/t1');
  await expect(link).toHaveAttribute('target', '_blank');
  expect(await link.evaluate((element) => element.tagName)).toBe('A');
});

test('TL-013 the assignee cell shows the short form, the mouse-over the long form, the id and the email address', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { assignee: berta })], []);
  await page.goto('/tasks');

  const cell = rowsOf(page).first().locator('[data-column="assignee"]');
  await expect(cell).toHaveText('B. Boss');
  await cell.getByText('B. Boss').hover();
  const details = page.getByRole('tooltip').filter({ hasText: 'Berta Boss' });
  await expect(details).toContainText('Berta Boss');
  await expect(details).toContainText('berta.boss');
  await expect(details).toContainText('berta@acme.test');
});

test('TL-015 a task the current user has claimed shows a bar before the name and the names stay aligned', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { assignee: clara }), task('t2', { assignee: berta })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const mine = rowsOf(page).nth(0).locator('[data-column="assignee"]');
  const other = rowsOf(page).nth(1).locator('[data-column="assignee"]');
  await expect(mine.getByTestId('claimed-bar')).toBeVisible();
  await expect(other.getByTestId('claimed-bar')).toBeHidden();
  const nameOf = async (cell: typeof mine) => (await cell.getByTestId('assignee-name').boundingBox())!.x;
  expect(await nameOf(mine)).toBe(await nameOf(other));
});

test('TL-016 the candidate users column is icon-wide and shows one or several people', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { candidateUsers: [berta] }), task('t2', { candidateUsers: [berta, clara] })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  await expect(rowsOf(page).nth(0).getByTestId('candidates-one')).toBeVisible();
  await expect(rowsOf(page).nth(1).getByTestId('candidates-several')).toBeVisible();
  const header = page.locator('[data-testid="task-header"] [data-column="candidateUsers"]');
  expect((await header.boundingBox())!.width).toBeLessThanOrEqual(56);
});

test('TL-018 a date column shows the date, or the time if the date is today, and the other on mouse-over', async ({ page }) => {
  const now = new Date();
  await answerTheCockpit(page, [task('t1', { dueDate: '2026-01-01T08:30:00Z' }), task('t2', { dueDate: now.toISOString() })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const past = rowsOf(page).nth(0).locator('[data-column="dueDate"] [title]');
  await expect(past).toHaveText(/2026/);
  await expect(past).toHaveAttribute('title', /8:30/);
  const today = rowsOf(page).nth(1).locator('[data-column="dueDate"] [title]');
  await expect(today).toHaveText(/\d{1,2}:\d{2}/);
  await expect(today).not.toHaveText(/\d{4}/);
  await expect(today).toHaveAttribute('title', /\d{4}/);
});

test('TL-024 every count comes from the count endpoint and no page is asked only for its total', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1')], []);
  const counted: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('/count')) counted.push(request.url()); });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  expect(counted.length).toBeGreaterThan(0);
  expect(requests.all).toEqual([expect.objectContaining({ pageSize: 20 })]);
});

test('TL-032 the list is white, frosted where the page is not', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const look = await page.locator('.task-list').evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, blur: style.backdropFilter };
  });
  expect(look.background).toMatch(/^rgba?\(255, 255, 255/);
  expect(look.blur).toContain('blur');
});

test('COL-015 a module column with the path of a fixed column does not replace it', async () => {
  const { fixedColumnsOf, withModuleColumns } = await import('../src/taskColumns');
  const fixed = fixedColumnsOf('OpenTasksWithoutFollowUp');
  const merged = withModuleColumns(fixed, [{ path: 'title', heading: 'columnNotes' }, { path: 'details.region' }]);

  expect(merged.map((column) => column.path)).toEqual([...fixed.map((column) => column.path), 'details.region']);
  expect(merged.find((column) => column.path === 'title')).toBe(fixed.find((column) => column.path === 'title'));
});

test('COL-017 a list wider than the window scrolls horizontally and the header scrolls with it', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const scroller = page.locator('.task-list .v-table__wrapper');
  expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  const headerCell = page.locator('[data-testid="task-header"] [data-column="note"]');
  const rowCell = rowsOf(page).first().locator('[data-column="note"]');
  const before = [(await headerCell.boundingBox())!.x, (await rowCell.boundingBox())!.x];
  await scroller.evaluate((element) => { element.scrollLeft = 120; });
  const after = [(await headerCell.boundingBox())!.x, (await rowCell.boundingBox())!.x];
  expect(after[0]).toBeLessThan(before[0]);
  expect(after[0] - before[0]).toBe(after[1] - before[1]);
});

test('COL-018 the room for both scroll bars is reserved, whether the list scrolls or not', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  // The test browser hides its scroll bars, so the rule is what can be checked: the style which reserves their room.
  const style = await page.locator('.task-list .v-table__wrapper').evaluate((element) => ({
    overflowX: getComputedStyle(element).overflowX,
    gutter: getComputedStyle(element).scrollbarGutter,
  }));
  expect(style).toEqual({ overflowX: 'scroll', gutter: 'stable' });
});

test('COL-019 a date with a time shows the date, a space and the time, never the T', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { dueDate: '2026-01-01T08:30:15Z' })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const due = rowsOf(page).first().locator('[data-column="dueDate"] [title]');
  const hover = await due.getAttribute('title');
  expect(hover).toMatch(/^1\/1\/2026 8:30:15/);
  expect(await rowsOf(page).first().innerText()).not.toMatch(/\dT\d/);
  expect(hover).not.toMatch(/\dT\d/);
});

test('COL-021 each fixed column has the path of its field and a sort path the server accepts', async () => {
  const { fixedColumnsOf, sortPathOf } = await import('../src/taskColumns');
  const columns = fixedColumnsOf('ClosedTasksOnly');
  const serverRule = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;

  expect(columns.find((column) => column.heading === 'columnCaseKind')?.path).toBe('workflowTitle');
  expect(columns.find((column) => column.heading === 'columnTitle')?.path).toBe('title');
  for (const column of columns) {
    expect(sortPathOf(column, 'de')).toMatch(serverRule);
  }
  expect(sortPathOf(columns.find((column) => column.path === 'workflowTitle')!, 'de')).toBe('workflowTitle.de');
  expect(sortPathOf(columns.find((column) => column.path === 'dueDate')!, 'de')).toBe('dueDate');
});

test('TL-033 a list that fails shows no rows and a toast without status code, and the next load tries again', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], [task('t9', { assignee: clara })]);
  await page.route('**/gui/api/v1/usertask', (route) =>
    route.fulfill({ status: 503, contentType: 'text/plain', body: 'database melted' }), { times: 1 });
  await page.goto('/tasks');

  await expect(page.getByRole('status').filter({ hasText: 'could not be loaded' })).toBeVisible();
  await expect(page.getByRole('status')).not.toContainText(/503|melted/);
  await expect(rowsOf(page)).toHaveCount(0);
  await expect(page.getByTestId('task-header')).toBeVisible();

  const toggle = page.getByTestId('list-toggle');
  await toggle.getByRole('link', { name: /My tasks/ }).click();
  await expect(rowsOf(page)).toHaveCount(1);
  await toggle.getByRole('link', { name: /All tasks/ }).click();
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowsOf(page).first()).toContainText('Check t1');
});
