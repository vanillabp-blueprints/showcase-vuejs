import { expect, test, type Page, type Request } from '@playwright/test';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', displayShort: 'C. Clerk', email: 'clara@acme.test' };
const berta = { id: 'berta.boss', display: 'Berta Boss', displayShort: 'B. Boss', email: 'berta@acme.test' };
const carl = { id: 'carl.cook', display: 'Carl Cook', displayShort: 'C. Cook', email: 'carl@acme.test' };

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

type Change = { method: string; path: string; query: Record<string, string>; body: unknown };

// The cockpit answers every request itself; what the list sends to change a task is collected.
const answerTheCockpit = async (page: Page, tasks: object[]) => {
  const changes: Change[] = [];
  const searched: string[] = [];
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0' } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/**/count', (route) => {
    const asked = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: asked.filters.map(({ key }) => ({ key, count: 1 })) } });
  });
  await page.route('**/gui/api/v1/updates', () => undefined);
  await page.route('**/gui/api/v1/usertask', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: tasks.length, totalPages: 1 }, userTasks: tasks } }));
  await page.route('**/gui/api/v1/usertask/**', (route) => {
    const request: Request = route.request();
    if (request.method() !== 'PATCH') return route.fallback();
    const url = new URL(request.url());
    changes.push({ method: request.method(), path: url.pathname.replace('/gui/api/v1', ''), query: Object.fromEntries(url.searchParams), body: request.postDataJSON() });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.route(/\/gui\/api\/v1\/user\?/, (route) => {
    const query = new URL(route.request().url()).searchParams.get('query') ?? '';
    searched.push(query);
    return route.fulfill({ json: { users: [carl, berta].filter((person) => person.display.toLowerCase().includes(query.toLowerCase())) } });
  });
  return { changes, searched };
};

const rowsOf = (page: Page) => page.getByTestId('task-row');
const rowOfTask = (page: Page, id: string) => rowsOf(page).filter({ has: page.getByRole('link', { name: `Check ${id}`, exact: true }) });
const toolbarOf = (page: Page) => page.getByTestId('task-toolbar');

test('TL-029 the tools stand in a toolbar above the rows, always shown, those on the selection disabled without one', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const toolbar = toolbarOf(page);
  await expect(toolbar).toBeVisible();
  const toolbarBox = (await toolbar.boundingBox())!;
  const rowBox = (await rowsOf(page).first().boundingBox())!;
  expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(rowBox.y + 1);

  const tools = ['Claim', 'Propose', 'Mark as read', 'Mark as unread', 'Note'];
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeDisabled();
  }
  await rowOfTask(page, 't1').getByRole('checkbox').check();
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeEnabled();
  }
});

test('TL-011 the id column is a checkbox which selects the row and the id is not shown', async ({ page }) => {
  await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const cell = rowOfTask(page, 't1').locator('[data-column="id"]');
  await expect(cell).not.toContainText('t1');
  await cell.getByRole('checkbox').check();
  await expect(rowOfTask(page, 't1').getByRole('checkbox').first()).toBeChecked();
  await expect(rowOfTask(page, 't2').locator('[data-column="id"]').getByRole('checkbox')).not.toBeChecked();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeEnabled();
  await cell.getByRole('checkbox').uncheck();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeDisabled();
});

test('TL-014 on mouse-over of the assignee cell a checkbox appears which claims the task or gives it back', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('free'), task('mine', { assignee: clara })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const free = rowOfTask(page, 'free').locator('[data-column="assignee"]');
  const claim = free.getByRole('checkbox');
  await expect(claim).toBeHidden();
  await free.hover();
  await expect(claim).toBeVisible();
  // The box is checked when the server has accepted the claim, not at the click.
  await claim.click();
  await expect(claim).toBeChecked();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ method: 'PATCH', path: '/usertask/free/claim', query: {} })]);
  await expect(free.getByTestId('assignee-name')).toHaveText('C. Clerk');

  const mine = rowOfTask(page, 'mine').locator('[data-column="assignee"]');
  await mine.hover();
  await expect(mine.getByRole('checkbox')).toBeChecked();
  await mine.getByRole('checkbox').click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toMatchObject({ path: '/usertask/mine/claim', query: { unclaim: 'true' } });
  await expect(mine.getByTestId('assignee-name')).toHaveCount(0);
});

test('TL-017 on mouse-over the candidate users column lists all persons, each with a bin icon that removes the person', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1', { candidateUsers: [berta, carl] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  await rowsOf(page).first().getByTestId('candidates-several').hover();
  const list = page.getByTestId('candidate-list');
  await expect(list).toContainText('B. Boss');
  await expect(list).toContainText('C. Cook');
  await list.getByRole('button', { name: 'Remove C. Cook' }).click();

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/assign', query: { unassign: 'true', userId: 'carl.cook' } }),
  ]);
  await expect(rowsOf(page).first().getByTestId('candidates-one')).toBeVisible();
});

test('TL-030 the details of propose lie over the list and do not move it', async ({ page }) => {
  const { changes, searched } = await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  await rowOfTask(page, 't1').getByRole('checkbox').first().check();

  const before = (await rowsOf(page).first().boundingBox())!;
  await toolbarOf(page).getByRole('button', { name: 'Propose', exact: true }).click();
  const details = page.getByTestId('propose-details');
  await expect(details).toBeVisible();
  await details.getByRole('textbox').fill('car');
  await expect.poll(() => searched).toContain('car');
  const after = (await rowsOf(page).first().boundingBox())!;
  expect(after).toEqual(before);
  expect(await details.evaluate((element) => getComputedStyle(element.closest('.v-overlay__content')!).position)).toBe('absolute');

  await details.getByText('Carl Cook').click();
  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/assign', query: { userId: 'carl.cook' }, body: { userTaskIds: ['t1'] } }),
  ]);
  await expect(details).toBeHidden();
  await expect(rowOfTask(page, 't1').getByTestId('candidates-one')).toBeVisible();
});

test('TL-025 a note is written per row and for all selected tasks at once', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1'), task('t2', { note: 'old' })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const cell = rowOfTask(page, 't1').locator('[data-column="note"]');
  await cell.click();
  await cell.getByRole('textbox').fill('call back');
  await cell.getByRole('textbox').press('Enter');
  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/note', body: { text: 'call back' } }),
  ]);
  await expect(cell).toHaveText('call back');

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await rowOfTask(page, 't2').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Note', exact: true }).click();
  const details = page.getByTestId('note-details');
  await details.getByRole('textbox').fill('all done');
  await details.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toMatchObject({ method: 'PATCH', path: '/usertask/note', body: { userTaskIds: ['t1', 't2'], text: 'all done' } });
  await expect(rowOfTask(page, 't2').locator('[data-column="note"]')).toHaveText('all done');
});
