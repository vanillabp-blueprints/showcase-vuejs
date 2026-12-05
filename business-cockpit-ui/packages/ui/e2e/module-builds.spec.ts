import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, clara } from './cockpitAnswers';
import { registryEntryOf, serveTheModules } from './modulesServed';

const manifestFile = join(import.meta.dirname, '../../../e2e/modules/react-module/dist/bc-manifest.json');
const builtManifest = () => JSON.parse(readFileSync(manifestFile, 'utf8')) as { entries: Record<string, string> } & Record<string, unknown>;

const header = (page: Page) => page.getByTestId('header-parts');
const note = (page: Page) => page.getByTestId('part-note');
const pause = (page: Page) => page.waitForTimeout(800);

const openTheCockpit = async (page: Page, registered = ['react-module']) => {
  await page.addInitScript(() => {
    const real = Date.now;
    Object.assign(window, { skewMs: 0 });
    Date.now = () => real() + (window as unknown as { skewMs: number }).skewMs;
  });
  await answerTheCockpit(page, []);
  const served = await serveTheModules(page, registered);
  return { ...served, open: () => page.goto('/tasks') };
};

const answerManifestWith = (page: Page, change: (manifest: ReturnType<typeof builtManifest>) => object, module = 'react-module') =>
  page.route(`**/wm/${module}/bc-manifest.json`, (route) => route.fulfill({ json: change(builtManifest()) }));

const answerFileWith = (page: Page, file: string, body: string) =>
  page.route(`**/wm/react-module/entries/${file}`, (route) => route.fulfill({ body, contentType: 'text/javascript' }));

const defineElement = (name: string) => `customElements.define('${name}', class extends HTMLElement { connectedCallback() { this.textContent = 'drawn'; } });`;
const headerAnswering = (name: string) => `export const header = () => [{ entry: 'HeaderElements', element: '${name}' }];`;

const skew = (page: Page, seconds: number) => page.evaluate((ms) => Object.assign(window, { skewMs: ms }), seconds * 1000);
const askHeader = (page: Page) =>
  page.evaluate(async (user) => {
    const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    return moduleHost.ask('react-module', 'Header', user);
  }, clara);

const nameOfDrawnPart = async (page: Page) => (await header(page).locator('> *').first().evaluate((element) => element.tagName.toLowerCase()));

test('EXT-048 after a new build with new names the next part comes from it without a reload, and the old web component stays defined', async ({ page }) => {
  const { open } = await openTheCockpit(page);
  await open();
  await expect(header(page).locator('> *')).toHaveCount(1);
  const oldName = await nameOfDrawnPart(page);
  await page.evaluate(() => Object.assign(window, { stillTheSamePage: true }));

  await answerManifestWith(page, (manifest) => ({ ...manifest, buildVersion: '0.2.0', entries: { ...manifest.entries, Header: 'entries/Header-NEW.js', HeaderElements: 'entries/HeaderElements-NEW.js' } }));
  await answerFileWith(page, 'Header-NEW.js', headerAnswering('react-module-newbuild-hello'));
  await answerFileWith(page, 'HeaderElements-NEW.js', defineElement('react-module-newbuild-hello'));
  await skew(page, 61);
  await askHeader(page);

  await expect(header(page).locator('react-module-newbuild-hello')).toHaveCount(1);
  await expect(header(page).locator(oldName)).toHaveCount(0);
  expect(await page.evaluate((name) => !!customElements.get(name), oldName)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { stillTheSamePage?: boolean }).stillTheSamePage)).toBe(true);
});

test('EXT-049 a new build which answers with a name an earlier build defined loads nothing, shows a note with a reload button and writes to the console', async ({ page, expectConsoleError }) => {
  expectConsoleError(/defined by an earlier build/);
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  const requested: string[] = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  const { open } = await openTheCockpit(page);
  await open();
  await expect(header(page).locator('> *')).toHaveCount(1);
  const oldName = await nameOfDrawnPart(page);

  await answerManifestWith(page, (manifest) => ({ ...manifest, buildVersion: '0.2.0', entries: { ...manifest.entries, Header: 'entries/Header-NEW.js', HeaderElements: 'entries/HeaderElements-NEW.js' } }));
  await answerFileWith(page, 'Header-NEW.js', headerAnswering(oldName));
  await answerFileWith(page, 'HeaderElements-NEW.js', defineElement(oldName));
  await skew(page, 61);
  await askHeader(page);

  await expect(note(page)).toBeVisible();
  await expect(note(page)).toContainText('react-module');
  await expect(page.getByTestId('part-reload')).toBeVisible();
  await expect(page.getByTestId('part-retry')).toHaveCount(0);
  expect(requested.some((path) => path.endsWith('HeaderElements-NEW.js'))).toBe(false);
  expect(messages.some((text) => text.includes('react-module') && text.includes(oldName))).toBe(true);
});

const refusedManifests: [string, (manifest: ReturnType<typeof builtManifest>) => object][] = [
  ['a manifestVersion higher than the loader knows', (manifest) => ({ ...manifest, manifestVersion: 2 })],
  ['a file which is a whole address', (manifest) => ({ ...manifest, entries: { ...manifest.entries, Header: 'https://evil.test/Header.js' } })],
  ['a file which starts with a slash', (manifest) => ({ ...manifest, entries: { ...manifest.entries, Header: '/entries/Header.js' } })],
  ['a file which climbs up with two dots', (manifest) => ({ ...manifest, entries: { ...manifest.entries, Header: '../other/Header.js' } })],
];
for (const [why, change] of refusedManifests) {
  test(`EXT-050 the loader refuses a manifest with ${why} and shows a note which names the module`, async ({ page }) => {
    const { open, asked } = await openTheCockpit(page);
    await answerManifestWith(page, change);
    await open();

    await expect(note(page)).toBeVisible();
    await expect(note(page)).toContainText('react-module');
    await pause(page);
    expect(asked.filter((path) => path.includes('entries/'))).toEqual([]);
  });
}

test('EXT-050 a field the loader does not know is ignored and a query or fragment at the end of a file is allowed', async ({ page }) => {
  const { open } = await openTheCockpit(page);
  await answerManifestWith(page, (manifest) => ({ ...manifest, futureField: { any: 1 }, entries: { ...manifest.entries, Header: `${manifest.entries.Header}?v=3` } }));
  await open();

  await expect(header(page).locator('> *')).toHaveCount(1);
  await expect(note(page)).toHaveCount(0);
});

test('EXT-051 a module which does not answer does not stop the others', async ({ page }) => {
  const { open } = await openTheCockpit(page, ['vue-module', 'react-module']);
  await page.route('**/wm/vue-module/bc-manifest.json', (route) => route.abort());
  await open();

  await expect(header(page).locator('> *')).toHaveCount(1);
  await expect(note(page)).toHaveCount(1);
  await expect(note(page)).toContainText('vue-module');
});

test('EXT-051 a module without a manifest has no parts and its manifest is not asked again in this session', async ({ page }) => {
  const { open } = await openTheCockpit(page, ['vue-module', 'react-module']);
  const manifestReads: string[] = [];
  await page.route('**/wm/vue-module/bc-manifest.json', (route) => {
    manifestReads.push(route.request().url());
    return route.fulfill({ status: 404, body: 'not found' });
  });
  await open();
  await expect(header(page).locator('> *')).toHaveCount(1);
  await pause(page);
  expect(manifestReads).toHaveLength(1);
  await expect(note(page)).toHaveCount(0);

  await skew(page, 130);
  await page.evaluate(async (user) => {
    const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    await moduleHost.ask('vue-module', 'Header', user);
    await moduleHost.ask('vue-module', 'Header', user);
  }, clara);
  expect(manifestReads).toHaveLength(1);
});

test('EXT-052 a module whose data entry exports no function of the expected name is loaded, shows nothing and the console names the module', async ({ page, expectConsoleError }) => {
  expectConsoleError(/exports no function/);
  const messages: string[] = [];
  page.on('console', (message) => message.type() === 'error' && messages.push(message.text()));
  const { open } = await openTheCockpit(page);
  await answerFileWith(page, 'Header-*.js*', 'export const somethingElse = () => [];');
  const asked = page.waitForRequest(/entries\/Header-/);
  await open();
  await asked;
  await pause(page);

  await expect(header(page).locator('> *')).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  expect(messages.some((text) => text.includes('react-module'))).toBe(true);
});

test('EXT-053 two modules of the registry with the same prefix cause a warning in the console which names both', async ({ page, expectConsoleError }) => {
  expectConsoleError(/same prefix/);
  const warnings: string[] = [];
  page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
  const { open } = await openTheCockpit(page);
  await page.route('**/gui/api/v1/workflow-module', (route) =>
    route.fulfill({ json: { modules: ['TaxiRide', 'taxi-ride', 'react-module'].map(registryEntryOf) } }));
  await page.route(/\/wm\/(TaxiRide|taxi-ride)\//, (route) => route.fulfill({ status: 404 }));
  await open();

  await expect.poll(() => warnings.some((text) => text.includes('TaxiRide') && text.includes('taxi-ride'))).toBe(true);
  expect(warnings.filter((text) => text.includes('react-module'))).toEqual([]);
});
