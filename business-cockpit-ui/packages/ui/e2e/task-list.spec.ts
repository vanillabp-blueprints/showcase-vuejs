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
