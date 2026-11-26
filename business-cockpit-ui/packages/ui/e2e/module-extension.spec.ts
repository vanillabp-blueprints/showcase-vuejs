import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { answerTheCockpit } from './cockpitAnswers';

const modulesFolder = join(import.meta.dirname, '../../../e2e/modules');
const contentTypes: Record<string, string> = { '.json': 'application/json', '.js': 'text/javascript' };

// The module with a Header entry and two modules whose manifests do not name it.
const registry = ['react-module', 'vue-module', 'angular-module'].map((id) => ({ id, version: 1, uri: `/wm/${id}/` }));

// The built test modules are served as the simulator will serve them, below /wm/<id>/.
const serveTheModules = async (page: Page) => {
  const asked: string[] = [];
  await page.route('**/gui/api/v1/workflow-module', (route) => route.fulfill({ json: { modules: registry } }));
  await page.route('**/wm/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/wm/', '');
    asked.push(path);
    const [moduleId, ...file] = path.split('/');
    return route.fulfill({
      body: readFileSync(join(modulesFolder, moduleId, 'dist', ...file)),
      contentType: contentTypes[extname(path)] ?? 'text/plain',
    });
  });
  return asked;
};

// The answers of the test for the settings are 404 on purpose; they are no message of a module.
const isAMessageOfTheModules = (message: ConsoleMessage) =>
  ['error', 'warning'].includes(message.type()) && !message.location().url.includes('/settings/');

const openTheCockpit = async (page: Page) => {
  await answerTheCockpit(page, []);
  const asked = await serveTheModules(page);
  const messages: string[] = [];
  page.on('console', (message) => isAMessageOfTheModules(message) && messages.push(message.text()));
  page.on('pageerror', (error) => messages.push(error.message));
  await page.goto('/tasks');
  return { asked, messages };
};

const headerPart = (page: Page) => page.getByTestId('header-parts').locator('> *').first();

// What a part does through the helper of the kit: one request, the answers on the same element.
const request = (page: Page, action: string, args: object = {}) =>
  headerPart(page).evaluate((element, [name, parameters]) => new Promise<unknown[]>((resolve) => {
    const answers: unknown[] = [];
    element.addEventListener('bc-response', (event) => answers.push((event as CustomEvent).detail));
    element.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'request-1', action: name, args: parameters } }));
    setTimeout(() => resolve(answers), 300);
  }), [action, args] as [string, object]);

test('EXT-010 the header asks every module the user may see, EXT-011 a module which names no Header causes no message', async ({ page }) => {
  const { asked, messages } = await openTheCockpit(page);
  await expect(headerPart(page)).toBeVisible();

  for (const { id } of registry) expect(asked).toContain(`${id}/bc-manifest.json`);
  expect(asked.filter((path) => path.startsWith('vue-module/') && path.includes('Header'))).toEqual([]);
  expect(messages).toEqual([]);
  await expect(page.getByTestId('header-parts').locator('> *')).toHaveCount(1);
});

test('EXT-005 a web component of a module renders inside an open shadow DOM, the styles of neither side reach the other', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerPart(page)).toBeVisible();
  await page.addStyleTag({ content: 'button { border: 9px solid red !important; }' });

  const part = await headerPart(page).evaluate((element) => {
    const button = element.shadowRoot?.querySelector('button');
    return {
      open: element.shadowRoot?.mode,
      text: button?.textContent,
      border: button ? getComputedStyle(button).borderTopWidth : undefined,
      lightDomHasIt: [...document.querySelectorAll('button')].some((one) => one.textContent === 'Start ride'),
      insideSees: element.shadowRoot?.querySelectorAll('button').length,
    };
  });
  expect(part.open).toBe('open');
  expect(part.text).toBe('Start ride');
  expect(part.border).not.toBe('9px');
  expect(part.lightDomHasIt).toBe(false);
  expect(part.insideSees).toBe(1);
});

test('EXT-007 a request is answered with exactly one response with the same request id', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerPart(page)).toBeVisible();
  await page.route('**/gui/api/v1/usertask/t1/claim*', (route) => route.fulfill({ status: 200, json: {} }));

  const answers = await request(page, 'userTask.claim', { userTaskId: 't1' });
  expect(answers).toEqual([{ requestId: 'request-1', ok: true }]);
});

test('EXT-008 an unknown action is answered with UNKNOWN_ACTION', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerPart(page)).toBeVisible();

  const answers = await request(page, 'acme.somethingNew');
  expect(answers).toHaveLength(1);
  expect(answers[0]).toMatchObject({ requestId: 'request-1', ok: false, error: { code: 'UNKNOWN_ACTION' } });
});

test('EXT-009 an action the server refuses is answered with REFUSED and the HTTP status', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerPart(page)).toBeVisible();
  await page.route('**/gui/api/v1/usertask/t1/claim*', (route) => route.fulfill({ status: 409, json: { message: 'taken' } }));

  const answers = await request(page, 'userTask.claim', { userTaskId: 't1' });
  expect(answers).toHaveLength(1);
  expect(answers[0]).toMatchObject({ requestId: 'request-1', ok: false, error: { code: 'REFUSED', status: 409 } });
});
