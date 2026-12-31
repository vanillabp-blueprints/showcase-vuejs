import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { waitForTheLastColumn } from './cockpitAnswers';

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

const firstPageOf = (tasks: object[]) => ({ number: 0, size: 20, totalElements: tasks.length, totalPages: 1 });

type Requests = { all: unknown[]; mine: unknown[]; counts: { filters: { key: string; mode?: string }[] }[]; settingsWritten: Record<string, unknown> };

type Answers = { countOf?: Record<string, number>; settings?: Record<string, unknown> };

const answerTheCockpit = async (page: Page, allTasks: object[], myTasks: object[], answers: Answers = {}) => {
  const requests: Requests = { all: [], mine: [], counts: [], settingsWritten: {} };
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => {
    const key = decodeURIComponent(route.request().url().split('/').pop()!);
    if (route.request().method() === 'PUT') {
      requests.settingsWritten[key] = route.request().postDataJSON();
      return route.fulfill({ status: 204 });
    }
    return key in (answers.settings ?? {}) ? route.fulfill({ json: answers.settings![key] }) : route.fulfill({ status: 404 });
  });
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/**/count', (route) => {
    const asked = route.request().postDataJSON() as { filters: { key: string; mode?: string }[] };
    requests.counts.push(asked);
    const counts = asked.filters.map(({ key, mode }) => ({ key, count: answers.countOf?.[mode ?? ''] ?? 1 }));
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts } });
  });
  await page.route('**/gui/api/v1/updates', () => undefined);
  await page.route('**/gui/api/v1/usertask', (route) => {
    requests.all.push(route.request().postDataJSON());
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: firstPageOf(allTasks), userTasks: allTasks } });
  });
  await page.route('**/gui/api/v1/current-user/usertask', (route) => {
    requests.mine.push(route.request().postDataJSON());
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: firstPageOf(myTasks), userTasks: myTasks } });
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

test('NAV-002 NAV-037 /my-tasks shows every task the server gives as the user\'s own, also one which names the user as a candidate, and asks without a filter', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1'), task('t2')], [task('t9', { assignee: clara }), task('t10', { candidateUsers: [clara] })]);
  const countedMine = page.waitForRequest('**/gui/api/v1/current-user/usertask/count');
  await page.goto('/my-tasks');

  await expect(rowsOf(page)).toHaveCount(2);
  await expect(rowsOf(page).first()).toContainText('Check t9');
  await expect(rowsOf(page).last()).toContainText('Check t10');
  expect(JSON.stringify([requests.mine[0], (await countedMine).postDataJSON()])).not.toContain('assignee');
  expect(requests.all).toEqual([]);
  expect(requests.mine).toHaveLength(1);
});

test('TL-005 each list keeps its primary filter under bc:<list>:primaryFilter', async () => {
  const { primaryFilterSettingKeyOf } = await import('../src/primaryFilters');
  expect(['all-tasks', 'my-tasks', 'cases'].map(primaryFilterSettingKeyOf)).toEqual(['bc:all-tasks:primaryFilter', 'bc:my-tasks:primaryFilter', 'bc:cases:primaryFilter']);
});

test('TL-005 my tasks writes its primary filter under its own key', async ({ page }) => {
  const requests = await answerTheCockpit(page, [], [task('t9')]);
  await page.goto('/my-tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await page.getByTestId('status-line').getByRole('button', { name: /^Closed/ }).click();
  await expect.poll(() => requests.settingsWritten).toEqual({ 'bc:my-tasks:primaryFilter': 'ClosedTasksOnly' });
});

test('NAV-003 my tasks asks rows and count below current-user and never filters on the assignee', async ({ page }) => {
  const urls: string[] = [];
  const bodies: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/gui/api/v1/')) { urls.push(new URL(request.url()).pathname); bodies.push(request.postData() ?? ''); }
  });
  await answerTheCockpit(page, [task('t1')], [task('t9')]);
  await page.goto('/my-tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await expect.poll(() => urls).toContain('/gui/api/v1/current-user/usertask/count');
  expect(urls).toContain('/gui/api/v1/current-user/usertask');
  expect(bodies.join('\n')).not.toMatch(/assignee/);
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
  await waitForTheLastColumn(page);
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

test('TL-032 in the dark look the list has the dark background of the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const [list, surface] = await page.locator('.task-list').evaluate((element) => {
    const channelsOf = (colour: string) => colour.match(/\d+/g)!.slice(0, 3).map(Number);
    return [channelsOf(getComputedStyle(element).backgroundColor), channelsOf(getComputedStyle(element).getPropertyValue('--v-theme-surface'))];
  });
  expect(list).toEqual(surface);
  expect(Math.max(...list)).toBeLessThan(64);
});

test('COL-015 a module column with the path of a fixed column does not replace it', async () => {
  const { fixedColumnsOf, withModuleColumns } = await import('../src/taskColumns');
  const fixed = fixedColumnsOf('all-tasks', 'OpenTasksWithoutFollowUp');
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
  await waitForTheLastColumn(page);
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
  const columns = fixedColumnsOf('all-tasks', 'ClosedTasksOnly');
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

const statusLineOf = (page: Page) => page.getByTestId('status-line');
const modesOf = (requests: unknown[]) => requests.map((request) => (request as { mode: string }).mode);

test('TL-001 the status line offers the primary filters of the interview with short translated labels', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], [], { settings: { 'bc:language': 'en' } });
  await page.goto('/tasks');

  const buttons = statusLineOf(page).getByRole('group').getByRole('button');
  await expect(buttons).toHaveText([/^Open/, /^All open/, /^Closed/]);

  await page.unrouteAll();
  await answerTheCockpit(page, [task('t1')], [], { settings: { 'bc:language': 'de' } });
  await page.reload();
  await expect(statusLineOf(page).getByRole('group').getByRole('button')).toHaveText([/^Offen/, /^Alle offenen/, /^Erledigt/]);
});

test('TL-002 the list opens with the default primary filter of the interview', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  expect(modesOf(requests.all)).toEqual(['OpenTasksWithoutFollowUp']);
  await expect(statusLineOf(page).getByRole('button', { name: /^Open/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(statusLineOf(page).getByRole('button', { name: /^Closed/ })).toHaveAttribute('aria-pressed', 'false');
});

test('TL-003 a primary filter shows its count in brackets, the count of the closed tasks only on mouse-over and not kept', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1')], [], {
    countOf: { OpenTasksWithoutFollowUp: 3, OpenTasksWithFollowUp: 5, ClosedTasksOnly: 7 },
  });
  await page.goto('/tasks');
  const line = statusLineOf(page);
  await expect(line.getByRole('button', { name: /^Open/ })).toHaveText('Open (3)');
  await expect(line.getByRole('button', { name: /^All open/ })).toHaveText('All open (5)');
  const closed = line.getByRole('button', { name: /^Closed/ });
  await expect(closed).toHaveText('Closed');
  const asksForClosed = () => requests.counts.filter(({ filters }) => filters.some(({ mode }) => mode === 'ClosedTasksOnly')).length;
  expect(asksForClosed()).toBe(0);

  await closed.hover();
  await expect(closed).toHaveText('Closed (7)');
  expect(asksForClosed()).toBe(1);

  await page.mouse.move(0, 0);
  await expect(closed).toHaveText('Closed');
  await closed.hover();
  await expect(closed).toHaveText('Closed (7)');
  expect(asksForClosed()).toBe(2);
});

test('TL-005 the primary filter last chosen is used again, the header counts keep the default', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  await statusLineOf(page).getByRole('button', { name: /^Closed/ }).click();
  await expect.poll(() => modesOf(requests.all)).toEqual(['OpenTasksWithoutFollowUp', 'ClosedTasksOnly']);
  await expect.poll(() => requests.settingsWritten).toEqual({ 'bc:all-tasks:primaryFilter': 'ClosedTasksOnly' });

  await page.unrouteAll();
  const again = await answerTheCockpit(page, [task('t1')], [], { settings: { 'bc:all-tasks:primaryFilter': 'ClosedTasksOnly' } });
  await page.reload();
  await expect(statusLineOf(page).getByRole('button', { name: /^Closed/ })).toHaveAttribute('aria-pressed', 'true');
  // The button is pressed from the saved setting before the list and the counts are asked, so wait for the requests.
  await expect.poll(() => modesOf(again.all)).toEqual(['ClosedTasksOnly']);
  const toggleModesOf = () => again.counts.flatMap(({ filters }) => filters.filter(({ key, mode }) => key === 'toggle' && mode !== 'InProgress').map(({ mode }) => mode));
  await expect.poll(() => toggleModesOf().length).toBeGreaterThan(0);
  expect(new Set(toggleModesOf())).toEqual(new Set(['OpenTasksWithoutFollowUp']));
});

test('TL-006 the status line shows a legend for new, changed and removed rows and for completed, cancelled and suspended rows', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');

  const legend = statusLineOf(page).getByTestId('legend');
  await expect(legend.getByTestId('legend-entry')).toHaveText(['New', 'Changed', 'Removed', 'Completed', 'Cancelled', 'Suspended']);
});

test('TL-009 the follow-up column shows only for the primary filter with follow-up', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const columns = () => page.locator('[data-testid="task-header"] [data-column]').evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute('data-column')));

  expect(await columns()).not.toContain('followUpDate');
  await statusLineOf(page).getByRole('button', { name: /^All open/ }).click();
  await expect.poll(columns).toContain('followUpDate');
  await statusLineOf(page).getByRole('button', { name: /^Closed/ }).click();
  await expect.poll(columns).not.toContain('followUpDate');
});

test('TL-010 the ended column shows only for the closed tasks and holds the date the task ended', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { endedAt: '2026-01-02T09:00:00Z', followUpDate: '2026-02-03T00:00:00Z' })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const headers = () => page.locator('[data-testid="task-header"] [data-column]').evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute('data-column')));

  expect(await headers()).not.toContain('endedAt');
  await statusLineOf(page).getByRole('button', { name: /^Closed/ }).click();
  await expect.poll(headers).toContain('endedAt');
  await expect(rowsOf(page).first().locator('[data-column="endedAt"]')).toHaveText('1/2/2026');
  await statusLineOf(page).getByRole('button', { name: /^All open/ }).click();
  await expect.poll(headers).not.toContain('endedAt');
  await expect(rowsOf(page).first().locator('[data-column="followUpDate"]')).toHaveText('2/3/2026');
});

test('TL-021 the default list asks for the open tasks without follow-up and shows what the server answers', async ({ page }) => {
  const requests = await answerTheCockpit(page, [task('t1')], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  expect(requests.all).toEqual([expect.objectContaining({ mode: 'OpenTasksWithoutFollowUp' })]);

  await statusLineOf(page).getByRole('button', { name: /^All open/ }).click();
  await expect.poll(() => requests.all.length).toBe(2);
  expect(requests.all[1]).toEqual(expect.objectContaining({ mode: 'OpenTasksWithFollowUp' }));
});

test('TL-028 the status line is a footer below the rows and stays visible while the rows scroll', async ({ page }) => {
  const many = Array.from({ length: 60 }, (_, index) => task(`t${index}`));
  await answerTheCockpit(page, many, []);
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/tasks');
  // The list draws the rows near the visible area, not all 60.
  await expect(rowsOf(page).first()).toBeVisible();

  const statusLine = statusLineOf(page);
  // The window of drawn rows grows while the list scrolls and the layout settles after the last scroll, so every try scrolls to the last drawn row and measures again.
  await expect.poll(async () => {
    const lastRow = rowsOf(page).last();
    await lastRow.scrollIntoViewIfNeeded();
    const lineBox = (await statusLine.boundingBox())!;
    const rowBox = (await lastRow.boundingBox())!;
    return { lineEnd: lineBox.y + lineBox.height <= 600, rowEndsAboveLine: rowBox.y + rowBox.height <= lineBox.y + 1 };
  }).toEqual({ lineEnd: true, rowEndsAboveLine: true });
  await expect(statusLine).toBeInViewport();
});

const rowOfTask = (page: Page, id: string) => rowsOf(page).filter({ has: page.getByRole('link', { name: `Check ${id}`, exact: true }) });

test('TL-007 a row whose task the user has not read is bold', async ({ page }) => {
  await answerTheCockpit(page, [task('unread'), task('seen', { read: '2026-01-01T09:00:00Z' })], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  await expect(rowOfTask(page, 'unread')).toHaveCSS('font-weight', '700');
  await expect(rowOfTask(page, 'seen')).toHaveCSS('font-weight', '400');
});

test('TL-023 a row looks as the state of its task says, the end deciding before the suspension', async ({ page }) => {
  const ended = '2026-01-02T09:00:00Z';
  await answerTheCockpit(page, [
    task('active', { read: ended }),
    task('completed', { read: ended, endedAt: ended, endReason: 'COMPLETED' }),
    task('cancelled', { read: ended, endedAt: ended, endReason: 'CANCELLED' }),
    task('suspended', { read: ended, suspendedAt: ended }),
    task('cancelledSuspended', { read: ended, endedAt: ended, endReason: 'CANCELLED', suspendedAt: ended }),
  ], []);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(5);

  const look = (id: string) => rowOfTask(page, id).evaluate((row) => {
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

  expect(await look('active')).toEqual({ grey: false, lighter: false, titleStruck: false, otherStruck: false });
  expect(await look('completed')).toEqual({ grey: true, lighter: false, titleStruck: false, otherStruck: false });
  expect(await look('cancelled')).toEqual({ grey: true, lighter: false, titleStruck: true, otherStruck: false });
  expect(await look('suspended')).toEqual({ grey: false, lighter: true, titleStruck: false, otherStruck: false });
  expect(await look('cancelledSuspended')).toEqual({ grey: true, lighter: false, titleStruck: true, otherStruck: false });
});
