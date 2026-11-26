import { expect, test, type Page } from '@playwright/test';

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
  await page.route(`**${loginOfTheBackend}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Login of the provider</title><h1>Login of the provider</h1>' }));
};

test('AUTH-002 an answer without a body sends the browser to the login of the backend', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200 }));

  await page.goto('/');

  await expect(page).toHaveURL(new RegExp(`${loginOfTheBackend}$`));
});

test('AUTH-003 after the login the user interface shows the user of the backend', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));

  await page.goto('/');

  await expect(page.getByTestId('current-user')).toHaveText('Clara Clerk');
  await expect(page).toHaveURL(/\/$/);
});

test('AUTH-004 a 401 on a later request sends the browser to the login and shows no error page', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ status: 401 }));
  await page.goto('/');
  await expect(page.getByTestId('current-user')).toBeVisible();

  // A later request of the user interface, made with the client the application configured.
  await page.evaluate(async () => {
    const { client } = await import('/src/generated/cockpit-gui-api/index.ts');
    await client.get({ url: '/app/current-user/settings/columns' }).catch(() => undefined);
  });

  await expect(page).toHaveURL(new RegExp(`${loginOfTheBackend}$`));
  await expect(page.getByText('Login of the provider').first()).toBeVisible();
  await expect(page.getByText(/error|failed|unauthorized/i)).toHaveCount(0);
});

test('AUTH-005 the user interface has no login form and no user management', async ({ page }) => {
  await answerTheApp(page, () => ({ status: 200, body: clerk }));

  await page.goto('/');
  await expect(page.getByTestId('current-user')).toBeVisible();

  await expect(page.locator('form, input[type=password], input[type=email]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /sign up|register|users/i })).toHaveCount(0);
});
