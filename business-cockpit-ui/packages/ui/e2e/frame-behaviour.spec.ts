import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', groups: [] };

const answerTheCockpit = async (page: Page) => {
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  for (const countPath of ['usertask', 'workflow', 'current-user/usertask']) {
    await page.route(`**/gui/api/v1/${countPath}/count`, (route) =>
      route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: [{ key: 'toggle', count: 1 }] } }));
  }
  await page.route('**/gui/api/v1/updates', () => new Promise(() => undefined));
};

// A marker on the window is gone once the browser loads a page.
const markThePage = (page: Page) => page.evaluate(() => { (window as unknown as { marker: string }).marker = 'same page'; });
const theMarker = (page: Page) => page.evaluate(() => (window as unknown as { marker?: string }).marker);

test('NAV-031 the header shows the title as a link to the start page on the page of a user task', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/tasks/some-task-id');

  const title = page.getByRole('banner').getByRole('link', { name: 'Business Cockpit' });
  await expect(title).toHaveAttribute('href', '/');
  await title.click();
  await expect(page).toHaveURL(/\/$/);
});

test('NAV-032 actions are buttons and only what leads to another page is a link', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await page.getByTestId('menu-button').click();

  await expect(page.locator('.v-app-bar')).toBeVisible();
  await expect(page.locator('.v-navigation-drawer')).toBeVisible();
  await expect(page.getByTestId('menu-button')).toHaveClass(/v-btn/);
  await expect(page.getByTestId('menu-button')).toHaveJSProperty('tagName', 'BUTTON');
  for (const language of ['English', 'Deutsch', 'Français', 'Español']) {
    await expect(page.getByRole('button', { name: language })).toHaveClass(/v-btn/);
  }
  // Every link has an address of this application or of the logout.
  const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  for (const href of hrefs) expect(href).toMatch(/^\//);
});

test('NAV-034 menu, toggle, title, back and forward change the screen without loading a page', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  await markThePage(page);

  await page.getByRole('banner').getByRole('link', { name: /Cases/ }).click();
  await expect(page).toHaveURL(/\/workflows$/);
  await page.getByTestId('menu-button').click();
  await page.getByTestId('menu').getByRole('link', { name: 'Notifications' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await page.getByRole('banner').getByRole('link', { name: 'Business Cockpit' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/notifications$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/workflows$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/notifications$/);

  expect(await theMarker(page)).toBe('same page');
});

test.describe('a browser in German', () => {
  test.use({ locale: 'de-DE' });

  test('I18N-002 the user interface starts in the default language, not in the one of the browser', async ({ page }) => {
    await answerTheCockpit(page);
    await page.goto('/');

    await expect(page.getByRole('banner').getByRole('link', { name: /^My tasks/ })).toBeVisible();
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu').getByText('Language')).toBeVisible();
  });
});
