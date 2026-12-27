import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowsOf, task } from './cockpitAnswers';
import { moduleIds, serveTheModules } from './modulesServed';

const rowOf = (workflowModuleId: string, id: string, extra: object = {}) => task(id, { workflowModuleId, ...extra });

const openTheCockpit = async (page: Page, tasks: object[], registered = moduleIds, late: string[] = []) => {
  await answerTheCockpit(page, tasks);
  const served = await serveTheModules(page, registered, late);
  await page.goto('/tasks');
  return served;
};

const sourcesOf = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (name === 'generated') return [];
    return statSync(path).isDirectory() ? sourcesOf(path) : [path];
  });

test('EXT-016 the registry is asked once, and no component of the user interface loads a module by itself', async ({ page }) => {
  const { registryAsked, asked } = await openTheCockpit(page, [rowOf('react-module', 'a'), rowOf('react-module', 'b')]);
  await expect(page.getByTestId('header-parts').locator('> *')).toHaveCount(2);
  await expect(rowsOf(page)).toHaveCount(2);

  expect(registryAsked.filter((one) => one === 'all')).toHaveLength(1);
  expect(asked.filter((path) => path.endsWith('bc-manifest.json'))).toHaveLength(moduleIds.length);

  const sources = sourcesOf(join(import.meta.dirname, '../src'));
  const importing = sources.filter((path) => /\bimport\(/.test(readFileSync(path, 'utf8').replace(/import\(\s*'\.[^']*'\s*\)/g, '')));
  expect(importing).toEqual([]);
});

test('EXT-019 a module which registered after the page loaded is added when the first row of it shows up', async ({ page }) => {
  const { registryAsked } = await openTheCockpit(
    page,
    [rowOf('angular-module', 'a'), rowOf('angular-module', 'b'), rowOf('hidden-module', 'c')],
    ['react-module'],
    ['angular-module'],
  );
  await expect(rowsOf(page)).toHaveCount(3);

  await expect.poll(() => registryAsked.filter((one) => one === 'angular-module')).toHaveLength(1);
  expect(registryAsked.filter((one) => one === 'hidden-module')).toHaveLength(1);
  // The module is in the registry once the answer has come: the parts of its next Header ask reach it.
  const modulesAsked = () => page.evaluate(async () => {
    const { moduleHost } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    return (await moduleHost.askAll('Header')).map(({ workflowModuleId }: { workflowModuleId: string }) => workflowModuleId).sort();
  });
  await expect.poll(modulesAsked).toEqual(['angular-module', 'react-module']);
});

test('EXT-021 a row with an unknown uiUriType is shown and says it cannot be opened here', async ({ page }) => {
  await openTheCockpit(page, [rowOf('react-module', 'known'), rowOf('react-module', 'strange', { uiUriType: 'PORTAL_TILE' })]);
  await expect(rowsOf(page)).toHaveCount(2);

  const strange = rowsOf(page).filter({ hasText: 'Check strange' });
  await expect(strange.getByText('Check strange')).toBeVisible();
  await expect(strange.getByRole('link')).toHaveCount(0);
  await expect(strange).toContainText('cannot be opened here');
  await expect(rowsOf(page).filter({ hasText: 'Check known' })).not.toContainText('cannot be opened here');
});

test('EXT-026 a row of the ES module type loads its parts through the loader, whatever the form of its address', async ({ page }) => {
  const addresses = ['/bc-manifest.json', 'https://elsewhere.test/other/bc-manifest.json', '/form'];
  const tasks = addresses.map((uiUri, index) => rowOf('vue-module', `v${index}`, { uiUri, bpmnProcessId: 'LoanApproval', taskDefinition: 'approveLoan' }));
  const requestsToOthers: string[] = [];
  page.on('request', (request) => request.url().includes('elsewhere.test') && requestsToOthers.push(request.url()));
  const { registryAsked } = await openTheCockpit(page, [...tasks, rowOf('react-module', 'ext', { uiUriType: 'EXTERNAL', uiUri: 'https://portal.test/x' })], ['react-module'], ['vue-module', 'react-module']);
  await expect(rowsOf(page)).toHaveCount(4);

  await expect.poll(() => registryAsked.filter((one) => one === 'vue-module')).toHaveLength(1);
  // The address of a row decides nothing; the module is the one of the registry and its manifest is the one of the loader.
  const form = await page.evaluate(async (row) => {
    const { askRow } = await import(/* @vite-ignore */ '/src/rowParts.ts');
    return askRow(row, 'UserTaskForm', row);
  }, tasks[1]);
  expect(form).toMatchObject({ entry: 'ApproveLoanForm' });
  expect(requestsToOthers).toEqual([]);
});

test('EXT-027 the entries of a module are named without ./ in front, as the types library names them', async ({ page }) => {
  const names = ['UserTaskList', 'WorkflowList', 'UserTaskForm', 'WorkflowPage'];
  for (const id of moduleIds) {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, `../../../e2e/modules/${id}/dist/bc-manifest.json`), 'utf8'));
    expect(Object.keys(manifest.entries)).toEqual(expect.arrayContaining(names));
    expect(Object.keys(manifest.entries).filter((name) => name.startsWith('./'))).toEqual([]);
  }
  await openTheCockpit(page, []);
  const failures = await page.evaluate(async ([ids, entries]) => {
    const { moduleHost, registerTheModules } = await import(/* @vite-ignore */ '/src/moduleHost.ts');
    await registerTheModules();
    const failed: string[] = [];
    for (const id of ids) {
      for (const entry of entries) {
        await moduleHost.ask(id, entry, {}).catch((error: Error) => failed.push(error.message));
      }
    }
    return failed;
  }, [moduleIds, names] as [string[], string[]]);
  expect(failures).toEqual([]);
});

test('EXT-029 one page shows parts of a React and an Angular module in a Vue cockpit', async ({ page }) => {
  await openTheCockpit(page, [], ['react-module', 'angular-module']);
  const parts = page.getByTestId('header-parts').locator('> *');
  await expect(parts).toHaveCount(2);

  const texts = await parts.evaluateAll((elements) => elements.map((element) => element.shadowRoot?.querySelector('div')?.textContent?.trim()));
  expect(texts.sort()).toEqual(['Onboarding open', 'Start ride']);
  const cockpit = await page.evaluate(() => ({ vue: !!document.querySelector('[data-v-app]') }));
  expect(cockpit.vue).toBe(true);
});

test('EXT-054 an answer of the registry which is no list of modules is reported with a clear message, and the cockpit still works', async ({ page, expectConsoleError }) => {
  expectConsoleError(/The registry of the workflow modules did not answer with a list of modules/);
  await answerTheCockpit(page, [task('a')]);
  await page.route('**/gui/api/v1/workflow-module', (route) => route.fulfill({ json: { unexpected: true } }));
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text()); });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await expect.poll(() => errors).toEqual([expect.stringContaining('did not answer with a list of modules')]);
});

test('EXT-055 a request for the registry which the browser breaks off by leaving the page is no console error', async ({ page }) => {
  await answerTheCockpit(page, [task('a')]);
  let asked = 0;
  let leftBehind = () => {};
  // The first page never gets an answer; the browser breaks its request off when the page is left.
  await page.route('**/gui/api/v1/workflow-module', async (route) => {
    asked += 1;
    if (asked === 1) await new Promise<void>((done) => { leftBehind = done; });
    else await route.fulfill({ json: { modules: [] } });
  });
  await page.goto('/tasks');
  await expect.poll(() => asked).toBe(1);
  await page.goto('/tasks/a');
  await expect.poll(() => asked).toBe(2);
  await page.waitForTimeout(300);
  leftBehind();
});
