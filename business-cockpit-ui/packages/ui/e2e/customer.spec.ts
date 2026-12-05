import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', displayShort: 'C. Clerk', email: 'clara@acme.test', groups: [] };

const aTask = {
  id: 't1',
  createdAt: '2026-01-01T08:00:00Z',
  updatedAt: '2026-01-01T08:00:00Z',
  workflowModuleId: 'orders',
  bpmnProcessId: 'order',
  workflowTitle: { en: 'Order' },
  businessId: 'B-t1',
  title: { en: 'Check t1' },
  taskDefinition: 'check',
  uiUri: '/form',
  uiUriType: 'ES_MODULES',
  workflowModuleUri: '/wm/orders',
};

// The cockpit answers every request itself; the settings of the user are kept like the server keeps them.
const answerTheCockpit = async (page: Page, settings: Record<string, unknown> = {}) => {
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => {
    const key = decodeURIComponent(route.request().url().split('/').pop()!);
    if (route.request().method() === 'PUT') {
      settings[key] = route.request().postDataJSON();
      return route.fulfill({ status: 204 });
    }
    return key in settings ? route.fulfill({ json: settings[key] }) : route.fulfill({ status: 404 });
  });
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/**/count', (route) => {
    const asked = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: asked.filters.map(({ key }) => ({ key, count: 1 })) } });
  });
  await page.route('**/gui/api/v1/updates', () => undefined);
  await page.route('**/gui/api/v1/usertask', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 1, totalPages: 1 }, userTasks: [aTask] } }));
  return settings;
};

const themeKey = 'bc:theme';
const darkBackground = 'rgb(24, 17, 6)';
const lightBackground = 'rgb(255, 255, 255)';

const backgroundOf = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('.v-application')!).backgroundColor);
const tokenOf = (page: Page, name: string) => page.evaluate((token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim(), name);
const vuetifyThemeOf = (page: Page) => page.evaluate(() => /v-theme--(\w+)/.exec(document.querySelector('.v-application')!.className)![1]);

const openMenu = async (page: Page) => {
  await page.getByTestId('menu-button').click();
  return page.getByTestId('menu').getByTestId('theme-switch');
};

test('CUST-001 the menu offers the choices system, light and dark, system selected at first', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/tasks');

  const themeSwitch = await openMenu(page);
  await expect(themeSwitch.getByRole('button')).toHaveText(['System', 'Light', 'Dark']);
  await expect(themeSwitch.getByRole('button', { name: 'System' })).toHaveClass(/v-btn--active/);
});

test('CUST-001 system follows the operating system, also when it changes while the cockpit is open', async ({ page }) => {
  await answerTheCockpit(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/tasks');
  await expect.poll(() => vuetifyThemeOf(page)).toBe('dark');
  expect(await backgroundOf(page)).toBe(darkBackground);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => vuetifyThemeOf(page)).toBe('light');
  expect(await backgroundOf(page)).toBe(lightBackground);
});

test('CUST-001 dark and light override the operating system and reach the custom properties of module parts', async ({ page }) => {
  await answerTheCockpit(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/tasks');
  expect(await tokenOf(page, '--bg')).toBe('#FFFFFF');
  expect(await tokenOf(page, '--bc-row-new')).toBe('#2E7D32');

  const themeSwitch = await openMenu(page);
  await themeSwitch.getByRole('button', { name: 'Dark' }).click();
  await expect.poll(() => vuetifyThemeOf(page)).toBe('dark');
  expect(await backgroundOf(page)).toBe(darkBackground);
  expect(await tokenOf(page, '--bg')).toBe('#181106');
  expect(await tokenOf(page, '--text-color')).toBe('#FFF8EB');
  expect(await tokenOf(page, '--bc-row-new')).toBe('#66BB6A');

  await page.emulateMedia({ colorScheme: 'dark' });
  await themeSwitch.getByRole('button', { name: 'Light' }).click();
  await expect.poll(() => vuetifyThemeOf(page)).toBe('light');
  expect(await backgroundOf(page)).toBe(lightBackground);
  expect(await tokenOf(page, '--bg')).toBe('#FFFFFF');
  expect(await tokenOf(page, '--bc-row-new')).toBe('#2E7D32');

  await themeSwitch.getByRole('button', { name: 'System' }).click();
  await expect.poll(() => vuetifyThemeOf(page)).toBe('dark');
});

test('CUST-001 the choice is kept as a user setting on the server and applies again after a reload', async ({ page }) => {
  const settings = await answerTheCockpit(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/tasks');
  const themeSwitch = await openMenu(page);
  await themeSwitch.getByRole('button', { name: 'Dark' }).click();
  await expect.poll(() => settings[themeKey]).toBe('dark');

  await page.reload();
  await expect.poll(() => vuetifyThemeOf(page)).toBe('dark');
  expect(await backgroundOf(page)).toBe(darkBackground);
  await expect(await openMenu(page).then((choices) => choices.getByRole('button', { name: 'Dark' }))).toHaveClass(/v-btn--active/);
});

test('CUST-001 a stored light choice wins over a dark operating system', async ({ page }) => {
  await answerTheCockpit(page, { [themeKey]: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/tasks');

  await expect.poll(() => vuetifyThemeOf(page)).toBe('light');
  expect(await backgroundOf(page)).toBe(lightBackground);
  expect(await tokenOf(page, '--bg')).toBe('#FFFFFF');
});

test('CUST-002 the status line offers open without follow-up, open with follow-up and closed', async ({ page }) => {
  await answerTheCockpit(page);
  const asked: string[] = [];
  await page.route('**/gui/api/v1/usertask', (route) => {
    asked.push((route.request().postDataJSON() as { mode: string }).mode);
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 1, totalPages: 1 }, userTasks: [aTask] } });
  });
  await page.goto('/tasks');

  await expect(page.getByTestId('task-row')).toHaveCount(1);
  const buttons = page.getByTestId('status-line').getByRole('group').getByRole('button');
  await expect(buttons).toHaveText([/^Open/, /^All open/, /^Closed/]);
  await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
  expect(asked).toEqual(['OpenTasksWithoutFollowUp']);
});
