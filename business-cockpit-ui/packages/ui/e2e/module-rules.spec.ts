import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, clara, rowsOf, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const headerOfReact = '**/wm/react-module/entries/Header-*.js*';
const headerElementsOfReact = '**/wm/react-module/entries/HeaderElements-*.js*';

const answerHeaderWith = (page: Page, answer: string) =>
  page.route(headerOfReact, (route) => route.fulfill({ body: `export const header = () => ${answer};`, contentType: 'text/javascript' }));

const openTheCockpit = async (page: Page, tasks: object[] = []) => {
  await answerTheCockpit(page, tasks);
  const served = await serveTheModules(page, ['react-module']);
  return { ...served, open: () => page.goto('/tasks') };
};

const header = (page: Page) => page.getByTestId('header-parts');
const note = (page: Page) => page.getByTestId('part-note');
const pause = (page: Page) => page.waitForTimeout(800);

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return errors;
};

test('EXT-041 an entry or an area the cockpit does not know is ignored without an error', async ({ page }) => {
  const errors = collectErrors(page);
  const { open } = await openTheCockpit(page);
  await answerHeaderWith(page, `[{ entry: 'NoSuchEntry', element: 'react-module-anything' }, { entry: 'HeaderElements', element: { unknownArea: 'react-module-other' } }]`);
  const asked = page.waitForRequest(/Header-/);
  await open();
  await asked;
  await pause(page);

  await expect(header(page).locator('> *')).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  await expect(page.getByTestId('part-loading')).toHaveCount(0);
  expect(errors.filter((text) => /react-module|NoSuchEntry|unknownArea/.test(text))).toEqual([]);
});

test('EXT-043 resting the mouse on a row or giving it the focus loads no file of a module', async ({ page }) => {
  const { open, asked } = await openTheCockpit(page, [task('a', { workflowModuleId: 'react-module', bpmnProcessId: 'TaxiRide', taskDefinition: 'assessRisk' })]);
  await open();
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(header(page).locator('> *')).toHaveCount(1);
  await pause(page);
  const before = [...asked];

  await rowsOf(page).first().hover();
  await rowsOf(page).first().getByRole('link').first().focus();
  await pause(page);

  expect(asked).toEqual(before);
});

const refusedNames = [
  ['no valid name of a custom element', 'react-module-Bad'],
  ['not the prefix of its module', 'other-module-part'],
];
for (const [why, name] of refusedNames) {
  test(`EXT-044 a name which is ${why} is refused with a note and a console message, and nothing is loaded`, async ({ page, expectConsoleError }) => {
  expectConsoleError(/is no valid name|does not start with/);
    const messages: string[] = [];
    page.on('console', (message) => messages.push(message.text()));
    const { open, asked } = await openTheCockpit(page);
    await answerHeaderWith(page, `[{ entry: 'HeaderElements', element: '${name}' }]`);
    await open();

    await expect(note(page)).toBeVisible();
    for (const part of ['react-module', name, 'react-module-']) await expect(note(page)).toContainText(part);
    await expect(page.getByTestId('part-retry')).toHaveCount(0);
    expect(messages.some((text) => text.includes(name) && text.includes('react-module-'))).toBe(true);
    expect(asked.filter((path) => path.includes('HeaderElements'))).toEqual([]);
  });
}

test('EXT-045 ten parts asked at the same time fetch the manifest and each file once', async ({ page }) => {
  const { open, asked } = await openTheCockpit(page);
  await open();
  await expect(header(page).locator('> *')).toHaveCount(1);
  const before = asked.length;

  await page.evaluate(async () => {
    const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    const form = { bpmnProcessId: 'TaxiRide', taskDefinition: 'assessRisk' };
    await Promise.all(
      Array.from({ length: 10 }, async () => moduleHost.draw('react-module', await moduleHost.ask('react-module', 'UserTaskForm', form))),
    );
  });

  const ofModule = asked.filter((path) => path.startsWith('react-module/'));
  expect(new Set(ofModule).size).toBe(ofModule.length);
  expect(asked.length).toBeGreaterThan(before);
});

test('EXT-046 a part whose web components are defined already is drawn without import, without waiting and without a loading state', async ({ page }) => {
  await page.addInitScript(() => {
    customElements.define('react-module-predefined', class extends HTMLElement {});
    Object.assign(window, { drawSpinners: 0 });
    new MutationObserver((records) => {
      const added = records.flatMap((record) => [...record.addedNodes]).filter((node): node is Element => node instanceof Element);
      const spinners = added.flatMap((node) => [...node.querySelectorAll('[data-step="draw"]'), ...(node.matches('[data-step="draw"]') ? [node] : [])]);
      (window as unknown as { drawSpinners: number }).drawSpinners += spinners.length;
    }).observe(document, { childList: true, subtree: true });
  });
  const { open, asked } = await openTheCockpit(page);
  await answerHeaderWith(page, `[{ entry: 'HeaderElements', element: 'react-module-predefined' }]`);
  await open();

  await expect(header(page).locator('react-module-predefined')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { drawSpinners: number }).drawSpinners)).toBe(0);
  expect(asked.filter((path) => path.includes('HeaderElements'))).toEqual([]);
});

test('EXT-047 the manifest is read without cache, again only after the recheck time, and a failed read keeps the manifest in hand', async ({ page }) => {
  await page.addInitScript(() => {
    const real = Date.now;
    Object.assign(window, { skewMs: 0, manifestCaches: [] as (string | undefined)[] });
    const realFetch = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).endsWith('bc-manifest.json')) (window as unknown as { manifestCaches: (string | undefined)[] }).manifestCaches.push(init?.cache);
      return realFetch(input, init);
    };
    Date.now = () => real() + (window as unknown as { skewMs: number }).skewMs;
  });
  const manifestReads: string[] = [];
  page.on('request', (request) => request.url().endsWith('react-module/bc-manifest.json') && manifestReads.push(request.url()));
  const { open } = await openTheCockpit(page);
  await open();
  await expect(header(page).locator('> *')).toHaveCount(1);
  expect(manifestReads).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as { manifestCaches: string[] }).manifestCaches)).toEqual(['no-cache']);

  const askHeader = () =>
    page.evaluate(async (user) => {
      const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
      return moduleHost.ask('react-module', 'Header', user);
    }, clara);
  const skew = (seconds: number) => page.evaluate((ms) => Object.assign(window, { skewMs: ms }), seconds * 1000);

  await skew(59);
  await askHeader();
  expect(manifestReads).toHaveLength(1);

  await skew(61);
  await askHeader();
  expect(manifestReads).toHaveLength(2);
  await askHeader();
  expect(manifestReads).toHaveLength(2);

  await page.route('**/wm/react-module/bc-manifest.json', (route) => route.abort());
  await skew(130);
  expect(await askHeader()).toBeInstanceOf(Array);
  expect(manifestReads).toHaveLength(3);
});
