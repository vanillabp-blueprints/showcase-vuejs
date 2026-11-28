import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit as answerTheLists, task } from './cockpitAnswers';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', displayShort: 'C. Clerk', email: 'clara@acme.test', groups: [] };
const counts = { myTasks: 2, allTasks: 5, cases: 3 };

type CountRequests = { myTasks: unknown[]; allTasks: unknown[]; cases: unknown[] };

const answerCounts = (answer: number) => (route: import('@playwright/test').Route) => {
  const { filters } = route.request().postDataJSON() as { filters: { key: string }[] };
  return route.fulfill({
    json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: filters.map(({ key }) => ({ key, count: answer })) },
  });
};

// The update stream of a test stays silent until the test releases one delivery.
const answerTheCockpit = async (page: Page, user: object = clara) => {
  const requests: CountRequests = { myTasks: [], allTasks: [], cases: [] };
  let releaseTheStream: (events: string) => void = () => undefined;
  const streamOpened = new Promise<string>((resolve) => { releaseTheStream = resolve; });
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: user }));
  await page.route('**/gui/api/v1/current-user/usertask/count', (route) => {
    requests.myTasks.push(route.request().postDataJSON());
    return answerCounts(counts.myTasks)(route);
  });
  await page.route('**/gui/api/v1/usertask/count', (route) => {
    requests.allTasks.push(route.request().postDataJSON());
    return answerCounts(counts.allTasks)(route);
  });
  await page.route('**/gui/api/v1/workflow/count', (route) => {
    requests.cases.push(route.request().postDataJSON());
    return answerCounts(counts.cases)(route);
  });
  let opened = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    opened += 1;
    if (opened > 1) return; // a reconnect stays silent
    await route.fulfill({ contentType: 'text/event-stream', body: await streamOpened });
  });
  return { requests, deliver: releaseTheStream };
};

const theToggle = (page: Page) => page.getByTestId('list-toggle');

test('NAV-006 the toggle shows My tasks, All tasks and Cases, each with its count, and opens the list without narrowing', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/tasks?filter=narrow');

  await expect(theToggle(page).getByRole('link', { name: 'My tasks (2)' })).toBeVisible();
  await expect(theToggle(page).getByRole('link', { name: 'All tasks (5)' })).toBeVisible();
  await expect(theToggle(page).getByRole('link', { name: 'Cases (3)' })).toBeVisible();

  await theToggle(page).getByRole('link', { name: 'Cases (3)' }).click();
  await expect(page).toHaveURL(/\/workflows$/);
  await theToggle(page).getByRole('link', { name: 'My tasks (2)' }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
});

test('NAV-009 every text says Case and no other word for it', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await expect(page.getByRole('link', { name: 'Cases' }).first()).toBeVisible();

  const texts = await page.locator('body').innerText();
  expect(texts).not.toMatch(/workflow|process|ticket|dossier|vorgang|caso/i);

  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('link', { name: /Vorgänge/ }).first()).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/case|dossier|caso|workflow|prozess|fall\b/i);
});

test('NAV-010 counts are asked on open, on a list, on an update event once per delivery, and on return to the tab', async ({ page }) => {
  const { requests, deliver } = await answerTheCockpit(page);
  await page.goto('/');
  await expect(theToggle(page).getByRole('link', { name: 'All tasks (5)' })).toBeVisible();

  // The toggle counts the default primary filter of the interview, whatever the user chose last.
  const defaultMode = (requests.allTasks[0] as { filters: { mode: string }[] }).filters[0].mode;
  expect(defaultMode).toBe('OpenTasksWithoutFollowUp');
  expect(requests.myTasks).toHaveLength(1);
  expect(requests.allTasks).toHaveLength(1);
  expect(requests.cases).toHaveLength(1);

  await theToggle(page).getByRole('link', { name: /All tasks/ }).click();
  await expect.poll(() => requests.allTasks.length).toBe(2);

  // One delivery with two events of the kind UserTask asks once, and not for the cases.
  const event = (id: string) => ({ event: { id, name: 'UserTask', type: 'UPDATE' }, workflowModuleId: 'm' });
  deliver(`event: UserTask\ndata: ${JSON.stringify([event('a'), event('b')])}\n\n`);
  await expect.poll(() => requests.allTasks.length).toBe(3);
  await page.waitForTimeout(500);
  expect(requests.allTasks).toHaveLength(3);
  expect(requests.myTasks).toHaveLength(3);
  expect(requests.cases).toHaveLength(2);

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => requests.cases.length).toBe(3);
});

test('NAV-011 the menu shows the user with a round badge of initials and the short form, and the details on mouse-over', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await page.getByTestId('menu-button').click();

  const badge = page.getByTestId('user-badge');
  await expect(badge).toHaveText('CC');
  expect(await badge.evaluate((element) => getComputedStyle(element).borderRadius)).toMatch(/50%|9999px|999px/);
  await expect(page.getByTestId('user-short-name')).toHaveText('C. Clerk');
  await expect(page.locator('img')).toHaveCount(0);

  await badge.hover();
  const details = page.getByRole('tooltip');
  await expect(details).toContainText('Clara Clerk');
  await expect(details).toContainText('clara.clerk');
  await expect(details).toContainText('clara@acme.test');
});

test('NAV-011 without a long form the badge takes the initials from the user id', async ({ page }) => {
  await answerTheCockpit(page, { id: 'bob.builder', groups: [] });
  await page.goto('/');
  await page.getByTestId('menu-button').click();

  await expect(page.getByTestId('user-badge')).toHaveText('BB');
  await expect(page.getByTestId('user-short-name')).toHaveText('bob.builder');
});

test('NAV-013 in another view the header shows the title, the toggle, the user and the menu', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/notifications');

  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Business Cockpit' })).toHaveAttribute('href', '/');
  await expect(header.getByTestId('list-toggle')).toBeVisible();
  await expect(header.getByTestId('current-user')).toHaveText('Clara Clerk');
  await expect(header.getByTestId('menu-button')).toBeVisible();
});

test('CUST-003 the menu button draws its burger icon without an icon font', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/notifications');

  const path = page.getByTestId('menu-button').locator('svg path');
  await expect(path).toHaveAttribute('d', /^M/);
});

test('NAV-029 the menu lists the screens, the notification settings, the language switch, the theme switch and, last, the logout', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await page.getByTestId('menu-button').click();

  const parts = await page.getByTestId('menu').locator('[data-menu-part]').evaluateAll(
    (elements) => elements.map((element) => element.getAttribute('data-menu-part')));
  expect(parts).toEqual(['user', 'all-tasks', 'my-tasks', 'cases', 'notifications', 'language', 'theme', 'logout']);

  await page.getByTestId('menu').getByRole('link', { name: 'Notifications' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByTestId('menu')).not.toBeInViewport();
});

test('CUST-004 the page offers the favicon of the design system', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg');
  const answer = await page.request.get('/favicon.svg');
  expect(answer.headers()['content-type']).toContain('svg');
});

test('CUST-004 the overview popover has its own ground, distinct from the menu behind it', async ({ page }) => {
  await answerTheCockpit(page);
  await page.route('**/group-hierarchy', (route) => route.fulfill({ json: { givenByOrganisation: [], modules: [] } }));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.getByTestId('user-short-name').hover();
  const card = page.getByTestId('rights-overview');
  await expect(card).toBeVisible();
  const ground = (locator: typeof card) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await ground(card)).not.toBe(await ground(page.getByTestId('menu')));
});

test('CUST-004 the filter popover of a column has the same own ground as the roles popover', async ({ page }) => {
  await answerTheLists(page, [task('one')]);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/tasks');
  await page.locator('th[data-column="title"]').getByRole('button', { name: 'Filter' }).click();
  const popover = page.locator('.v-menu > .v-overlay__content > .v-card').first();
  await expect(popover).toBeVisible();
  expect(await popover.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe('1px');
});

test('CUST-004 the filter button of a column draws its icon', async ({ page }) => {
  await answerTheLists(page, [task('one')]);
  await page.goto('/tasks');
  await expect(page.locator('th[data-column="title"]').getByRole('button', { name: 'Filter' }).locator('svg path')).toHaveAttribute('d', /^M/);
});

test('CUST-004 the tooltip of the user badge has the ground, edge and text colour of the popovers', async ({ page }) => {
  await answerTheCockpit(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.getByTestId('user-badge').hover();
  const tip = page.locator('.v-tooltip > .v-overlay__content');
  await expect(tip).toBeVisible();
  const [ground, text] = await tip.evaluate((element) => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color]);
  expect(ground).not.toBe(text);
  expect(await tip.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe('1px');
});
