import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

const loginOfTheBackend = '/oauth2/authorization/keycloak';
const clerk = { id: 'clerk', display: 'Clara Clerk', groups: [{ id: 'clerks', display: 'Clerks' }] };

const answerTheApp = async (page: Page, currentUser: () => { status: number; body?: unknown }) => {
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', buildTime: '2026-01-01T00:00:00Z' } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => {
    const { status, body } = currentUser();
    return body === undefined
      ? route.fulfill({ status, body: '' })
      : route.fulfill({ status, json: body });
  });
  for (const countPath of ['usertask', 'workflow', 'current-user/usertask']) {
    await page.route(`**/gui/api/v1/${countPath}/count`, (route) =>
      route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: [{ key: 'toggle', count: 0 }] } }));
  }
  // The update stream stays open and silent.
  await page.route('**/gui/api/v1/updates', () => new Promise(() => undefined));
  await page.route(`**${loginOfTheBackend}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Login of the provider</title><h1>Login of the provider</h1>' }));
};

test('AUTH-002 an answer without a body sends the browser to the login of the backend', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200 }));

  await page.goto('/');

  await expect(page).toHaveURL(new RegExp(`${loginOfTheBackend}$`));
});

test('AUTH-002 a 401 to the question for the current user sends the browser to the login of the backend', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 401 }));
  let pageRequests = 0;
  await page.route('**/some/screen', (route) => { pageRequests++; return route.fallback(); });

  await page.goto('/some/screen');

  await expect(page).toHaveURL(new RegExp(`${loginOfTheBackend}$`));
  expect(pageRequests, 'the page is not loaded again and again').toBe(1);
});

test('AUTH-003 after the login the user interface shows the user of the backend', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));

  await page.goto('/');

  await expect(page.getByTestId('current-user')).toHaveText('Clara Clerk');
  await expect(page).toHaveURL(/\/$/);
});

// The backend answers a page without a login with the login of the provider, here a page of its own.
const theLogin = {
  contentType: 'text/html',
  body: '<title>Login of the provider</title><h1>Login of the provider</h1>',
};

const askForALaterRequest = (page: Page) =>
  page.evaluate(async () => {
    const { client } = await import('/src/generated/cockpit-gui-api/index.ts');
    // Not waited for: the refusal makes the page load again, and the page which asked is gone then.
    void client.get({ url: '/app/current-user/settings/columns' }).catch(() => undefined);
  });

test('AUTH-004 AUTH-010 a 401 on a later request loads the current address again as a whole page', async ({ page }) => {
  let loggedIn = true;
  await answerTheApp(page, () => ({ status: 200, body: clerk }));
  // The settings of the user are read at the start, so only a request after the logout is refused.
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) =>
    route.fulfill(loggedIn ? { status: 404 } : { status: 401 }));
  // The backend asks for the login before every page, so a page without a login is the login.
  const pageRequests: string[] = [];
  await page.route('**/some/screen**', (route) => {
    pageRequests.push(route.request().url());
    return loggedIn ? route.fallback() : route.fulfill(theLogin);
  });
  await page.goto('/some/screen?filter=open');
  await expect(page.getByTestId('current-user')).toBeVisible();

  loggedIn = false;
  await askForALaterRequest(page);

  await expect(page.getByText('Login of the provider').first()).toBeVisible();
  expect(pageRequests).toHaveLength(2);
  await expect(page.getByText(/error|failed|unauthorized/i)).toHaveCount(0);

  // After the login the backend sends the browser back to the same address.
  loggedIn = true;
  await page.reload();
  await expect(page).toHaveURL(/\/some\/screen\?filter=open$/);
  await expect(page.getByTestId('current-user')).toBeVisible();
});

test('AUTH-005 the user interface has no login form and no user management', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));

  await page.goto('/');
  await expect(page.getByTestId('current-user')).toBeVisible();

  await expect(page.locator('form, input[type=password], input[type=email]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /sign up|register|users/i })).toHaveCount(0);
});

test('AUTH-009 a deep link without a login shows the login, after the login the user interface shows the user', async ({ page }) => {
  let loggedIn = false;
  await answerTheApp(page, () => ({ status: 200, body: clerk }));
  await page.route('**/deep/link**', (route) =>
    loggedIn ? route.fallback() : route.fulfill(theLogin));

  await page.goto('/deep/link?x=1');
  await expect(page.getByText('Login of the provider').first()).toBeVisible();
  await expect(page.getByTestId('current-user')).toHaveCount(0);

  loggedIn = true;
  await page.goto('/deep/link?x=1');
  await expect(page.getByTestId('current-user')).toHaveText('Clara Clerk');
});

test('AUTH-006 the user interface asks nothing in the background to stay logged in', async ({ page }) => {
  const requestsOfTheApp: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/gui/api/')) requestsOfTheApp.push(request.url());
  });
  await answerTheApp(page, () => ({ status: 200, body: clerk }));

  await page.goto('/');
  await expect(page.getByTestId('current-user')).toBeVisible();
  // The start asks for the counts and the list after the user is known; the wait begins when the start has gone quiet.
  const startIsQuiet = async () => {
    const seen = requestsOfTheApp.length;
    await page.waitForTimeout(500);
    return seen === requestsOfTheApp.length;
  };
  await expect.poll(startIsQuiet).toBe(true);
  const afterTheStart = requestsOfTheApp.length;
  await page.waitForTimeout(3000);

  expect(requestsOfTheApp.length).toBe(afterTheStart);
});

test('AUTH-007 the logout is a link to /logout, followed as a whole page', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));
  const logouts: string[] = [];
  await page.route('**/logout', (route) => {
    logouts.push(route.request().resourceType());
    return route.fulfill({ status: 302, headers: { location: '/' } });
  });
  await page.goto('/');

  await page.getByTestId('menu-button').click();
  await page.getByTestId('logout').click();

  await expect(page).toHaveURL(/\/$/);
  expect(logouts).toEqual(['document']);
});
