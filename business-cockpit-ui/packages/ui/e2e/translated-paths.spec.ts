import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { screens } from '../src/screens';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', groups: [] };
const languages = ['en', 'de', 'fr', 'es'] as const;

// What the server holds as the user's settings, and what the user interface wrote.
const answerTheCockpit = async (page: Page, offered = 'en,de,fr,es', settingsHeld: Record<string, unknown> = {}) => {
  const settingsWritten: Record<string, unknown> = {};
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: offered } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => {
    const key = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!);
    if (route.request().method() === 'PUT') {
      settingsWritten[key] = route.request().postDataJSON();
      return route.fulfill({ status: 200, json: {} });
    }
    return key in settingsHeld ? route.fulfill({ json: settingsHeld[key] }) : route.fulfill({ status: 404 });
  });
  await page.route('**/gui/api/v1/**/count', (route) => {
    const { filters } = route.request().postDataJSON() as { filters: { key: string }[] };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: filters.map(({ key }) => ({ key, count: 1 })) } });
  });
  await page.route('**/gui/api/v1/updates', () => new Promise(() => undefined));
  await page.route(/\/gui\/api\/v1\/(current-user\/)?(usertask|workflow)(\?.*)?$/, (route) => {
    const isCases = route.request().url().includes('/workflow');
    const row = { id: 'a1', createdAt: '2026-01-01T08:00:00Z', updatedAt: '2026-01-01T08:00:00Z', workflowModuleId: 'orders', bpmnProcessId: 'order', workflowTitle: { en: 'Order' }, businessId: 'B-1', title: { en: 'Check a1' }, taskDefinition: 'check', uiUri: '/form', uiUriType: 'ES_MODULES', workflowModuleUri: '/wm/orders' };
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 1, totalPages: 1 }, [isCases ? 'workflows' : 'userTasks']: [row] } });
  });
  return { settingsWritten };
};

const pathsOf = (screen: string) => screens.find(({ name }) => name === screen)!.paths;

test('NAV-014 every screen has the paths of Q-ROUTES in every language', () => {
  expect(pathsOf('all-tasks')).toEqual({ en: '/tasks', de: '/aufgaben', fr: '/taches', es: '/tareas' });
  expect(pathsOf('my-tasks')).toEqual({ en: '/my-tasks', de: '/meine-aufgaben', fr: '/mes-taches', es: '/mis-tareas' });
  expect(pathsOf('task')).toEqual({ en: '/tasks/:id', de: '/aufgaben/:id', fr: '/taches/:id', es: '/tareas/:id' });
  expect(pathsOf('cases')).toEqual({ en: '/workflows', de: '/vorgaenge', fr: '/dossiers', es: '/casos' });
  expect(pathsOf('workflow')).toEqual({ en: '/workflows/:id', de: '/vorgaenge/:id', fr: '/dossiers/:id', es: '/casos/:id' });
  expect(pathsOf('notifications')).toEqual({ en: '/notifications', de: '/benachrichtigungen', fr: '/notifications', es: '/notificaciones' });
});

// The menu comes when the cockpit has asked who is logged in and in which language. Left earlier, the browser breaks these
// requests off, and Vue reports the broken start of the page as an unhandled error.
const pageIsReady = (page: Page) => expect(page.getByTestId('menu-button')).toBeVisible();

for (const viewer of languages) {
  test(`NAV-014 the path of every language opens its screen for a viewer in ${viewer}`, async ({ page }) => {
    await answerTheCockpit(page, 'en,de,fr,es', { 'bc:language': viewer });
    for (const language of languages) {
      await page.goto(pathsOf('my-tasks')[language]);
      await expect(page.getByTestId('task-row')).toHaveCount(1);
      await page.goto(pathsOf('task')[language].replace(':id', 'a1'));
      await expect(page.getByTestId('back-to-list')).toBeVisible();
    }
  });
}

test('NAV-015 the path of another language is replaced by the path of the viewer, without a new entry in the history', async ({ page }) => {
  await answerTheCockpit(page, 'en,de,fr,es', { 'bc:language': 'de' });
  await page.goto('/workflows');
  await pageIsReady(page);
  await page.goto('/tasks/a1?tab=notes#top');

  await expect(page).toHaveURL(/\/aufgaben\/a1\?tab=notes#top$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/workflows$|\/vorgaenge$/);
});

test('CUST-007 the singular paths of the pages from before still open the page and the address shows the path of today', async ({ page }) => {
  await answerTheCockpit(page, 'en,de,fr,es', { 'bc:language': 'de' });
  const taskPage = /\/aufgaben\/a1\?tab=notes$/;
  const casePage = /\/vorgaenge\/a1\?tab=notes$/;
  for (const [older, today, shownBy] of [
    ['/aufgabe/a1', taskPage, 'back-to-list'], ['/tache/a1', taskPage, 'back-to-list'], ['/tarea/a1', taskPage, 'back-to-list'],
    ['/vorgang/a1', casePage, 'case-page'], ['/dossier/a1', casePage, 'case-page'], ['/caso/a1', casePage, 'case-page'],
  ] as const) {
    await page.goto('/meine-aufgaben');
    await expect(page.getByTestId('task-row')).toHaveCount(1);
    await page.goto(`${older}?tab=notes`);
    await expect(page).toHaveURL(today);
    await expect(page.getByTestId(shownBy)).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/meine-aufgaben$/);
  }
});

test('NAV-016 switching the language replaces the address with the path of the new language, without a new entry in the history', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/tasks?filter=narrow');
  await pageIsReady(page);
  await page.goto('/my-tasks?filter=narrow');
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Español' }).click();
  await expect(page).toHaveURL(/\/mis-tareas\?filter=narrow$/);
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Français' }).click();
  await expect(page).toHaveURL(/\/mes-taches\?filter=narrow$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/tasks\?filter=narrow$/);
});

test('NAV-028 links of the user interface use the path of the current language and keep the query', async ({ page }) => {
  await answerTheCockpit(page, 'en,de,fr,es', { 'bc:language': 'fr' });
  await page.goto('/tasks');
  await expect(page).toHaveURL(/\/taches$/);
  await expect(page.getByTestId('task-row').getByRole('link', { name: 'Check a1' })).toHaveAttribute('href', '/taches/a1');
  await expect(page.getByTestId('list-toggle').getByRole('link').last()).toHaveAttribute('href', '/dossiers');

  await page.goto('/workflows');
  await expect(page.getByTestId('task-row').getByRole('link', { name: 'Check a1' })).toHaveAttribute('href', '/dossiers/a1');
});

test('SET-003 the language is read from the server and written to the server when it is chosen', async ({ page }) => {
  const { settingsWritten } = await answerTheCockpit(page, 'en,de,fr,es', { 'bc:language': 'es' });
  await page.goto('/');
  await expect(page.getByTestId('list-toggle')).toContainText('Casos');

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect.poll(() => settingsWritten['bc:language']).toBe('de');
});

test('I18N-003 the menu offers the languages of additionalProperties below its entries, and only those', async ({ page }) => {
  await answerTheCockpit(page, 'en,de');
  await page.goto('/');
  await page.getByTestId('menu-button').click();

  const offered = page.getByTestId('menu').locator('[data-menu-part="language"] button');
  await expect(offered).toHaveText(['English', 'Deutsch']);
  const parts = await page.getByTestId('menu').locator('[data-menu-part]').evaluateAll((all) => all.map((one) => one.getAttribute('data-menu-part')));
  expect(parts.indexOf('language')).toBeGreaterThan(parts.indexOf('notifications'));
});

test('I18N-003 a language the server does not offer is not taken from the setting', async ({ page }) => {
  await answerTheCockpit(page, 'en,de', { 'bc:language': 'fr' });
  await page.goto('/');
  await expect(page.getByTestId('list-toggle')).toContainText('Cases');
});
