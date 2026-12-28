import { type BrowserContext, expect, type Locator, type Page, type Request } from '@playwright/test';

export const clara = { id: 'clara.clerk', display: 'Clara Clerk', displayShort: 'C. Clerk', email: 'clara@acme.test' };
export const berta = { id: 'berta.boss', display: 'Berta Boss', displayShort: 'B. Boss', email: 'berta@acme.test' };
export const carl = { id: 'carl.cook', display: 'Carl Cook', displayShort: 'C. Cook', email: 'carl@acme.test' };

export const task = (id: string, extra: object = {}) => ({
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

export type Change = { method: string; path: string; query: Record<string, string>; body: unknown };

// The cockpit answers every request itself; what the list sends to change a task is collected.
// A context answers for every tab it opens, a page for itself alone.
export const answerTheCockpit = async (page: Page | BrowserContext, tasks: object[]) => {
  const changes: Change[] = [];
  const searched: string[] = [];
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ status: route.request().method() === 'PUT' ? 204 : 404 }));
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/**/count', (route) => {
    const asked = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: asked.filters.map(({ key }) => ({ key, count: 1 })) } });
  });
  await page.route('**/gui/api/v1/updates', () => undefined);
  // A task put on follow-up stays out of the list of the open tasks until its date has come.
  const isPutAside = (one: { followUpDate?: string }) => !!one.followUpDate && new Date(one.followUpDate) > new Date();
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, (route) => {
    const { mode } = route.request().postDataJSON() as { mode?: string };
    const shown = mode === 'OpenTasksWithoutFollowUp' ? tasks.filter((one) => !isPutAside(one)) : tasks;
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: shown.length, totalPages: 1 }, userTasks: shown } });
  });
  await page.route('**/gui/api/v1/usertask/**', (route) => {
    const request: Request = route.request();
    if (request.method() !== 'PATCH') return route.fallback();
    const url = new URL(request.url());
    changes.push({ method: request.method(), path: url.pathname.replace('/gui/api/v1', ''), query: Object.fromEntries(url.searchParams), body: request.postDataJSON() });
    const followUp = url.pathname.match(/\/usertask\/([^/]+)\/follow-up-date$/);
    if (followUp) {
      const remembered = tasks.find((one) => (one as { id: string }).id === followUp[1]) as { followUpDate?: string };
      remembered.followUpDate = (request.postDataJSON() as { timestamp?: string } | null)?.timestamp;
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.route(/\/gui\/api\/v1\/user\?/, (route) => {
    const query = new URL(route.request().url()).searchParams.get('query') ?? '';
    searched.push(query);
    return route.fulfill({ json: { users: [carl, berta].filter((person) => person.display.toLowerCase().includes(query.toLowerCase())) } });
  });
  return { changes, searched };
};


export const rowsOf = (page: Page) => page.getByTestId('task-row');
export const rowOfTask = (page: Page, id: string) => rowsOf(page).filter({ has: page.getByRole('link', { name: `Check ${id}`, exact: true }) });
export const toolbarOf = (page: Page) => page.getByTestId('task-toolbar');

// The workflow module of the tasks above is not registered. The list learns this shortly after its rows have come and adds a column
// which says so, and that moves all other columns aside. A test which measures places in the list waits for this column first.
export const waitForTheLastColumn = (page: Page): Promise<void> =>
  expect(page.locator('[data-testid="task-header"] [data-failed-module]')).toBeAttached();

// Moves the mouse over a place of the list until what it opens is there. The last column may still come and move the others aside.
// A place moved away from under the mouse opens nothing, and the mouse has to enter it again.
export const hoverUntil = (place: Locator, opened: Locator): Promise<void> =>
  expect(async () => {
    await place.page().mouse.move(0, 0);
    await place.hover();
    await expect(opened).toBeVisible({ timeout: 1000 });
  }).toPass();

// The same for something in the place which shows only under the mouse and is then clicked. A click which did not get through is
// tried again with the mouse entering anew.
export const hoverAndClick = (place: Locator, shown: Locator): Promise<void> =>
  expect(async () => {
    await place.page().mouse.move(0, 0);
    await place.hover();
    await shown.click({ timeout: 1000 });
  }).toPass();
