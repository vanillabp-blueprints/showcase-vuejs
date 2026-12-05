import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit } from './cockpitAnswers';
import { moduleIds, serveTheModules } from './modulesServed';

const modulesFolder = join(import.meta.dirname, '../../../e2e/modules');
const frameworkMarkers = /@license React|__CLIENT_INTERNALS_|__SECRET_INTERNALS_|__v_isRef|__vue_app__|@license Angular|ɵɵdefineComponent|__zone_symbol__/;

const filesOf = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesOf(path) : [path];
  });

const dataEntryLimit = 32 * 1024;

// The files of a built module which hold code of its framework (by its markers, or because a data entry could not be that large),
// as the address the cockpit would fetch them from.
const frameworkFilesOf = (id: string): string[] => {
  const dist = join(modulesFolder, id, 'dist');
  return filesOf(dist)
    .filter((path) => path.endsWith('.js'))
    .filter((path) => statSync(path).size > dataEntryLimit || frameworkMarkers.test(readFileSync(path, 'utf8')))
    .map((path) => `/wm/${id}${path.slice(dist.length)}`);
};

const visualFileOf = (id: string, entry: string): string => {
  const manifest = JSON.parse(readFileSync(join(modulesFolder, id, 'dist/bc-manifest.json'), 'utf8'));
  return `/wm/${id}/${manifest.entries[entry]}`;
};

const openTheCockpit = async (page: Page, registered: string[]) => {
  await answerTheCockpit(page, []);
  const served = await serveTheModules(page, registered);
  return { ...served, open: () => page.goto('/tasks') };
};

// The header asks every registered module as soon as it shows; a test which registers another module waits for that.
const openWithTheHeaderAsked = async (page: Page, registered: string[]) => {
  // The dev server sends hundreds of source files, and the default buffer of 250 entries would drop the later files of the modules.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  const { open } = await openTheCockpit(page, registered);
  const headerAsked = page.waitForRequest(/vue-module\/bc-manifest/);
  await open();
  await headerAsked;
};

// What the browser itself fetched of the modules, as its resource timing shows.
const fetchedOfModules = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    performance.getEntriesByType('resource').map((one) => new URL(one.name).pathname).filter((path) => path.startsWith('/wm/')),
  );

const askModules = (page: Page, steps: { id: string; entry: string; args: unknown[]; draw?: boolean }[]) =>
  page.evaluate(async (steps) => {
    const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    for (const { id, entry, args, draw } of steps) {
      if (!moduleHost.isRegistered(id)) moduleHost.register(id, `/wm/${id}/`);
      const answer = await moduleHost.ask(id, entry, ...args);
      if (draw) await moduleHost.draw(id, answer);
    }
  }, steps);

const dataEntryOfHeader = (answer: string) => `export const header = () => ${answer};`;
const headerOfReact = '**/wm/react-module/entries/Header-*.js*';
const headerElementsOfReact = '**/wm/react-module/entries/HeaderElements-*.js*';
const answerHeaderWith = (page: Page, answer: string) =>
  page.route(headerOfReact, (route) => route.fulfill({ body: dataEntryOfHeader(answer), contentType: 'text/javascript' }));
const failOnce = async (page: Page, pattern: string) => {
  let failed = false;
  await page.route(pattern, (route) => (failed ? route.fallback() : ((failed = true), route.abort())));
};

const note = (page: Page) => page.getByTestId('part-note');

test('EXT-031 no page loads zone.js, and an Angular part works without it', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  const { open } = await openTheCockpit(page, ['angular-module']);
  await open();

  const part = page.getByTestId('header-parts').locator('> *');
  await expect(part).toHaveCount(1);
  await expect(part.locator('xpath=.')).toBeVisible();
  expect(await part.evaluate((element) => element.shadowRoot?.querySelector('div')?.textContent?.trim())).toBe('Onboarding open');
  expect(requested.filter((url) => /zone/i.test(url))).toEqual([]);
  expect(await page.evaluate(() => Object.getOwnPropertyNames(window).filter((name) => name.includes('__zone_symbol__')))).toEqual([]);
});

test('EXT-033 a retry reads the manifest and imports again, and a second failure offers to reload the page', async ({ page }) => {
  const { asked, open } = await openTheCockpit(page, ['react-module']);
  await page.route(headerOfReact, (route) => route.abort());
  const headerRequests: string[] = [];
  page.on('request', (request) => /Header-/.test(request.url()) && headerRequests.push(request.url()));
  await open();

  await expect(note(page)).toBeVisible();
  await expect(page.getByTestId('part-retry')).toBeVisible();
  await expect(page.getByTestId('part-reload')).toHaveCount(0);
  const manifestsRead = () => asked.filter((path) => path.endsWith('bc-manifest.json')).length;
  expect(manifestsRead()).toBe(1);
  expect(headerRequests).toHaveLength(1);

  await page.getByTestId('part-retry').click();
  await expect.poll(manifestsRead).toBe(2);
  await expect(page.getByTestId('part-reload')).toBeVisible();
  expect(headerRequests).toHaveLength(2);
});

test('EXT-034 loading the data entries of the test modules fetches no file of their frameworks', async ({ page }) => {
  await openWithTheHeaderAsked(page, ['vue-module']);

  const asks = moduleIds.flatMap((id) =>
    [['UserTaskList', {}], ['WorkflowList', {}], ['UserTaskForm', {}], ['WorkflowPage', {}], ['Header', {}]].map(([entry, argument]) => ({ id, entry: entry as string, args: [argument] })),
  );
  await askModules(page, asks);

  const fetched = await fetchedOfModules(page);
  expect(fetched.filter((path) => path.endsWith('.js')).length).toBeGreaterThan(moduleIds.length);
  for (const id of moduleIds) {
    expect(frameworkFilesOf(id).length).toBeGreaterThan(0);
    expect(fetched.filter((path) => frameworkFilesOf(id).includes(path))).toEqual([]);
  }
});

test('EXT-035 a visual entry loads when its web component is about to be shown, and only that one', async ({ page }) => {
  await openWithTheHeaderAsked(page, ['vue-module']);
  const form = { id: 'react-module', entry: 'UserTaskForm', args: [{ bpmnProcessId: 'TaxiRide', taskDefinition: 'assessRisk' }] };

  await askModules(page, [form]);
  const afterAsking = await fetchedOfModules(page);
  for (const visual of ['AssessRiskForm', 'RidePage', 'HeaderElements']) {
    expect(afterAsking).not.toContain(visualFileOf('react-module', visual));
  }

  await askModules(page, [{ ...form, draw: true }]);
  const afterDrawing = await fetchedOfModules(page);
  expect(afterDrawing).toContain(visualFileOf('react-module', 'AssessRiskForm'));
  expect(afterDrawing).not.toContain(visualFileOf('react-module', 'RidePage'));
  expect(afterDrawing).not.toContain(visualFileOf('react-module', 'HeaderElements'));
});

test('EXT-036 EXT-037 a web component not defined in time shows a note naming the module, the entry and the component, and the console says the same', async ({ page, expectConsoleError }) => {
  expectConsoleError(/never-defined" within 10 seconds/);
  test.setTimeout(40_000);
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  const { open } = await openTheCockpit(page, ['react-module']);
  await answerHeaderWith(page, `[{ entry: 'HeaderElements', element: 'react-module-never-defined' }]`);
  await open();

  await expect(note(page)).toBeVisible({ timeout: 20_000 });
  for (const part of ['react-module', 'HeaderElements', 'react-module-never-defined']) {
    await expect(note(page)).toContainText(part);
    expect(messages.some((message) => message.includes(part))).toBe(true);
  }
  await expect(page.getByTestId('part-retry')).toHaveCount(0);
});

test('EXT-037 a function which answers undefined is no error and shows no note', async ({ page }) => {
  const { open } = await openTheCockpit(page, ['react-module']);
  await answerHeaderWith(page, 'undefined');
  const asked = page.waitForRequest(/Header-/);
  await open();
  await asked;

  await expect(page.getByTestId('header-parts').locator('> *')).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  await expect(page.getByTestId('part-loading')).toHaveCount(0);
});

test('EXT-037 a failed load of a data entry shows a note with a retry button, and the retry draws the part', async ({ page }) => {
  const { open } = await openTheCockpit(page, ['react-module']);
  await failOnce(page, headerOfReact);
  await open();

  await expect(note(page)).toBeVisible();
  await page.getByTestId('part-retry').click();
  await expect(page.getByTestId('header-parts').locator('> *')).toHaveCount(1);
  await expect(note(page)).toHaveCount(0);
});

test('EXT-037 a visual entry shows its own loading state, and a failed load of it shows a note with a retry button', async ({ page }) => {
  const { open } = await openTheCockpit(page, ['react-module']);
  await failOnce(page, headerElementsOfReact);
  await open();
  await expect(note(page)).toBeVisible();

  await page.route(headerElementsOfReact, async (route) => {
    await new Promise((done) => setTimeout(done, 700));
    await route.fallback();
  });
  await page.getByTestId('part-retry').click();
  await expect(page.getByTestId('part-loading')).toBeVisible();
  await expect(page.getByTestId('header-parts').locator('> *')).toHaveCount(1);
  await expect(page.getByTestId('part-loading')).toHaveCount(0);
});

test('EXT-037 an element which cannot be created shows a note naming the module and the web component', async ({ page, expectConsoleError }) => {
  expectConsoleError(/cannot be created/);
  await page.addInitScript(() => {
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function (name: string, ...rest: [ElementCreationOptions?]) {
      if (name.includes('-start-ride')) throw new Error('cannot create');
      return create.call(this, name, ...rest);
    } as typeof create;
  });
  const { open } = await openTheCockpit(page, ['react-module']);
  await open();

  await expect(note(page)).toBeVisible();
  await expect(note(page)).toContainText('react-module');
  await expect(note(page)).toContainText('-start-ride');
  await expect(page.getByTestId('part-retry')).toHaveCount(0);
});
