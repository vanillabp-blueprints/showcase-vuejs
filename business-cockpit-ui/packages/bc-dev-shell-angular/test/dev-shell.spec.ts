import { defaultUsers } from '../../../e2e/simulator/src/simulator.ts';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// One test rewrites the source of the module to see the hot reload, so the tests of this file must not run side by side.
test.describe.configure({ mode: 'default' });

const reviewFormFile = fileURLToPath(new URL('../test-app/module/review-form.ts', import.meta.url));
// The drop-down is searchable, so it is a combobox whose entries open in a list.
const choose = async (page: Page, label: string, entry: string) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: entry, exact: true }).click();
};
const heading = (page: Page) => page.getByTestId('form-heading');

test('DS-003 the dev shell shows the user task the simulator reports, not sample data', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toHaveText('Review: Review the contract');
  await expect(page.getByTestId('form-amount')).toHaveText('Amount 120');
});

test('DS-003 the drop-down lists the user tasks of the simulator, newest first, in blocks of 20', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('combobox', { name: 'User task' }).click();
  // The language select has options too, so only the list of the drop-down counts.
  const options = page.getByRole('listbox', { name: 'User task' }).getByRole('option');
  await expect(options.nth(0)).toHaveText('Approve the contract');
  await expect(options.nth(1)).toHaveText('Review the contract');
  await expect(options).toHaveCount(20);
  await page.getByRole('button', { name: 'More' }).click();
  await expect(options).toHaveCount(22);
  await expect(page.getByRole('button', { name: 'More' })).toBeHidden();
});

test('DS-004 the dev shell switches between user tasks, and between user tasks and cases', async ({ page }) => {
  await page.goto('/tasks');
  await choose(page, 'User task', 'Review the contract');
  await expect(page).toHaveURL(/\/tasks\/task-review$/);
  await expect(heading(page)).toHaveText('Review: Review the contract');

  await choose(page, 'User task', 'Approve the contract');
  await expect(page).toHaveURL(/\/tasks\/task-approve$/);
  await expect(heading(page)).toHaveText('Approve: Approve the contract');

  await page.getByRole('link', { name: 'Cases' }).click();
  await expect(page).toHaveURL(/\/workflows$/);
  await choose(page, 'Case', 'Contract 4711');
  await expect(page).toHaveURL(/\/workflows\/case-1$/);
  await expect(heading(page)).toHaveText('Case: Contract 4711');
});

test('DS-004 a user task without a form of the module gets a note, not a blank page', async ({ page }) => {
  await page.goto('/tasks/task-filler-1');
  await expect(page.getByRole('status')).toContainText('has no form for this user task');
});

test('DS-002 the component is drawn in a web component with a shadow root', async ({ page }) => {
  await page.goto('/tasks/task-review');
  const host = page.locator('test-module-review--review-document--form');
  await expect(host).toHaveCount(1);
  expect(await host.evaluate((element) => element.shadowRoot?.mode)).toBe('open');
});

test('DS-002 the styles of a component are written into its shadow root, not into the head of the page', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toHaveCSS('text-decoration-line', 'underline');
  const inHead = await page.evaluate(() => [...document.head.querySelectorAll('style')].some((style) => style.textContent!.includes('text-decoration-line')));
  expect(inHead).toBe(false);
});

test.describe.serial('hot module replacement', () => {
  let original: string;
  test.beforeAll(() => {
    original = readFileSync(reviewFormFile, 'utf8');
  });
  test.afterAll(() => writeFileSync(reviewFormFile, original));

  test('DS-002 the dev server swaps the component while the developer types, without reloading the page', async ({ page }) => {
    await page.goto('/tasks/task-review');
    await expect(heading(page)).toHaveText('Review: Review the contract');
    await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));

    writeFileSync(reviewFormFile, original.replace('Review: {', 'Reviewing: {'));

    await expect(heading(page)).toHaveText('Reviewing: Review the contract');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

    // Put the file back inside the test and wait for the swap back, so the rebuild of ng serve cannot disturb the tests that follow.
    writeFileSync(reviewFormFile, original);
    await expect(heading(page)).toHaveText('Review: Review the contract');
  });
});

test('DS-005 the page of a user task has the header and the areas of the cockpit, and the theme of the design system', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/tasks/task-filler-20');
  await expect(page.locator('header.dev-shell-bar').getByRole('link', { name: 'User tasks' })).toBeVisible();
  const taskPage = page.getByTestId('task-page');
  const body = taskPage.locator('[data-area="body"] > test-module-review--areas--body');
  const information = taskPage.locator('.column [data-area="information"] > test-module-review--areas--information');
  const actions = taskPage.locator('.column [data-area="actions"] > test-module-review--areas--actions');
  await expect(body).toHaveCount(1);
  await expect(information).toHaveCount(1);
  await expect(actions).toHaveCount(1);
  const [bodyBox, informationBox, actionsBox] = await Promise.all([body, information, actions].map((part) => part.boundingBox()));
  expect(bodyBox!.x).toBeLessThan(informationBox!.x);
  expect(informationBox!.y).toBeLessThan(actionsBox!.y);
  expect(await taskPage.evaluate((element) => [getComputedStyle(element).display, getComputedStyle(element.querySelector('.body')!).overflowY, element.getBoundingClientRect().height])).toEqual(['flex', 'auto', 800 - 64]);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-amber').trim())).toBe('#FFC000');
  // The header is as high as the app bar of the cockpit and has a border below it.
  expect(await page.locator('header.dev-shell-bar').evaluate((element) => [element.getBoundingClientRect().height, getComputedStyle(element).borderBottomWidth])).toEqual([64, '1px']);
});

test('DS-005 the page of a case has the same header and areas', async ({ page }) => {
  await page.goto('/workflows/case-1');
  await expect(page.locator('header.dev-shell-bar')).toBeVisible();
  await expect(page.getByTestId('case-page').locator('[data-area="all"] > test-module-review--case--page')).toHaveCount(1);
});

test('DS-006 a toast of showNotification is shown in its level, and a sticky one stays until it is clicked away', async ({ page }) => {
  await page.clock.install();
  await page.goto('/tasks/task-review');
  await page.getByTestId('notify').click();
  await page.getByTestId('notify-sticky').click();
  const saved = page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'Saved' });
  const sticky = page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'Look here' });
  await expect(saved).toBeVisible();
  await expect(saved).toHaveAttribute('data-level', 'success');
  await expect(sticky).toHaveAttribute('data-level', 'warning');
  await page.clock.fastForward(10_000);
  await expect(saved).toHaveCount(0);
  await expect(sticky).toBeVisible();
  await sticky.getByText('Look here').click();
  await expect(sticky).toHaveCount(0);
});

test('DS-027 openDialog shows the component of its element in a modal dialog, closeDialog resolves openDialog with the result', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('open-dialog').click();
  const dialog = page.getByTestId('part-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('mat-dialog-container', { has: dialog })).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.locator('test-module-review--confirm--dialog')).toHaveCount(1);
  expect(await dialog.locator('test-module-review--confirm--dialog').evaluate((element) => element.shadowRoot?.textContent)).toContain('Sign it?');
  // The dialog waits for the answer of the part, so the Escape key does not close it.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  // A modal dialog takes the clicks away from the page below it.
  await expect(page.getByTestId('form-heading').click({ trial: true, timeout: 500 })).rejects.toThrow();
  await dialog.locator('test-module-review--confirm--dialog').getByTestId('dialog-yes').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveText('done yes');
});

test('DS-005 DS-027 in the dark look the controls of the browser are dark and the dialog has the surface of the theme, as in the cockpit', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/tasks/task-review');
  await page.getByTestId('open-dialog').click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  const surface = page.locator('.mdc-dialog__surface');
  await expect(surface).toHaveCSS('background-color', 'rgb(33, 22, 8)');
  await expect(surface).toHaveCSS('background-image', 'none');
});

test('DS-027 a toast above an open dialog leaves its web component where it is, with what the user has typed', async ({ page }) => {
  // A web component which is moved in the page is disconnected and connected again, and may lose what it holds.
  await page.addInitScript(() => {
    const counted = window as unknown as { connected: Record<string, number> };
    counted.connected = {};
    const define = customElements.define.bind(customElements);
    customElements.define = (name, element, options) => {
      const connectedCallback = element.prototype.connectedCallback;
      element.prototype.connectedCallback = function () {
        counted.connected[name] = (counted.connected[name] ?? 0) + 1;
        connectedCallback?.call(this);
      };
      define(name, element, options);
    };
  });
  await page.goto('/tasks/task-review');
  await page.getByTestId('open-dialog').click();
  await page.getByTestId('dialog-remark').fill('half a sentence');

  await page.getByTestId('dialog-notify').click();
  await expect(page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'Checked' })).toBeVisible();

  await expect(page.getByTestId('dialog-remark')).toHaveValue('half a sentence');
  expect(await page.evaluate(() => (window as unknown as { connected: Record<string, number> }).connected['test-module-review--confirm--dialog'])).toBe(1);
  await page.getByTestId('dialog-yes').click();
  await expect(page.getByTestId('outcome')).toHaveText('done yes');
});

test('DS-007 the developer chooses the language, and the part gets it', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(page.getByTestId('form-language')).toHaveText('Language en');
  await expect(page.locator('.dev-shell-language option')).toHaveText(['English', 'Deutsch', 'Français', 'Español']);
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(page.getByTestId('form-language')).toHaveText('Language de');
});

test('DS-008 a function the simulator does not answer says so in a toast and still resolves', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('claim').click();
  await expect(page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'The simulator does not answer "userTask.claim"' })).toBeVisible();
  await expect(page.getByTestId('outcome')).toHaveText('done undefined');
});

test('DS-008 an action the dev shell does not know is refused with its name, and a toast tells the developer', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('unknown').click();
  await expect(page.getByTestId('outcome')).toHaveText('The dev shell does not do the action "cockpit.somethingElse".');
  await expect(page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'cockpit.somethingElse' })).toBeVisible();
});

test('DS-009 getUserTasks returns the user tasks of the case, from the simulator', async ({ page }) => {
  await page.goto('/workflows/case-1');
  await expect(page.getByTestId('case-task')).toHaveText(['Approve the contract', 'Review the contract']);
});

test('DS-016 the dev shell of Angular runs zoneless, as a module does in the cockpit', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toHaveText('Review: Review the contract');
  // zone.js patches the browser and sets `Zone`; a zoneless application loads none.
  expect(await page.evaluate(() => 'Zone' in window)).toBe(false);
  // Change detection still follows a signal: the language chosen reaches the part without a zone.
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(page.getByTestId('form-language')).toHaveText('Language de');
});

test('DS-010 the dev server forwards /official-api and /dev-shell to the simulator and /wm/<id>/ to the workflow module', async ({ request }) => {
  const modules = await request.get('/official-api/gui/api/v1/workflow-module');
  expect(modules.ok()).toBe(true);
  expect(await modules.json()).toHaveProperty('modules');
  const users = await request.get('/dev-shell/user/all');
  expect((await users.json()).map((user: { id: string }) => user.id)).toEqual(defaultUsers.map((user) => user.id));
  const fromModule = await request.get('/wm/test-module/greeting');
  expect(await fromModule.text()).toBe('hello from the workflow module');
});

test('DS-010 an unknown path is answered with the start page', async ({ page }) => {
  const response = await page.goto('/nothing/here');
  expect(response!.status()).toBe(200);
  await expect(page.locator('header.dev-shell-bar').getByRole('link', { name: 'User tasks' })).toBeVisible();
});

test('DS-011 the dev shell has no lists, no live updates and no login', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toBeVisible();
  expect(requested.filter((path) => /\/updates$|login|logout/.test(path))).toEqual([]);
  await expect(page.locator('table, [role="grid"]')).toHaveCount(0);
  await expect(page.getByLabel('Password')).toHaveCount(0);
});

test('DS-011 the part gets the user of the simulator as currentUser, with the groups', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(page.getByTestId('form-user')).toHaveText('User nobody');
  await chooseUser(page, 'john');
  await expect(page.getByTestId('form-user')).toHaveText('User john groups ADMIN,RISK_ASSESSMENT,CUSTOMER_SERVICE');
});

const chooseUser = async (page: Page, name: string) => {
  await page.locator('.dev-shell-user').selectOption({ label: name });
};
const loginCookie = async (page: Page) => (await page.context().cookies()).find((cookie) => cookie.name === 'bc');
const subjectOf = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub;

test('DS-012 the dev shell offers the users of the simulator', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(page.locator('.dev-shell-user option')).toHaveText(['No user', ...defaultUsers.map((user) => user.id)]);
});

test('DS-012 picking a user sets a real JWT cookie, switching changes it, deselecting removes it', async ({ page }) => {
  await page.goto('/tasks/task-review');
  expect(await loginCookie(page)).toBeUndefined();
  await chooseUser(page, 'john');
  await expect(page.getByTestId('form-user')).toContainText('User john');
  expect(subjectOf((await loginCookie(page))!.value)).toBe('john');
  await chooseUser(page, 'jane');
  await expect(page.getByTestId('form-user')).toContainText('User jane');
  expect(subjectOf((await loginCookie(page))!.value)).toBe('jane');
  await chooseUser(page, 'No user');
  await expect(page.getByTestId('form-user')).toHaveText('User nobody');
  expect(await loginCookie(page)).toBeUndefined();
});

test('DS-013 the header of the module is tried in the header of the dev shell', async ({ page }) => {
  await page.goto('/tasks/task-review');
  const button = page.locator('header.dev-shell-bar test-module-header--button');
  await expect(button).toHaveCount(1);
  await expect(button.getByTestId('header-button')).toHaveText('Hello nobody');
  await chooseUser(page, 'jane');
  await expect(button.getByTestId('header-button')).toHaveText('Hello jane');
  await button.getByTestId('header-button').click();
  await expect(page.locator('mat-snack-bar-container .dev-shell-toast', { hasText: 'Header button clicked' })).toBeVisible();
});

test('DS-011 a simulator which answers 200 without a body when nobody is signed in works too', async ({ page }) => {
  // The simulator 1.0.0 answers like this; the simulator of the tests answers 401, as later releases do.
  await page.route('**/official-api/gui/api/v1/app/current-user', async (route) => {
    const response = await route.fetch();
    return response.status() === 401 ? route.fulfill({ status: 200, body: '' }) : route.fulfill({ response });
  });
  await page.goto('/tasks/task-review');
  const button = page.locator('header.dev-shell-bar test-module-header--button').getByTestId('header-button');
  await expect(button).toHaveText('Hello nobody');
  await expect(page.getByTestId('form-user')).toHaveText('User nobody');
  await chooseUser(page, 'jane');
  await expect(button).toHaveText('Hello jane');
  await chooseUser(page, 'No user');
  await expect(button).toHaveText('Hello nobody');
  await expect(page.getByTestId('form-user')).toHaveText('User nobody');
});

test('DS-014 sendTo delivers a message to the part of another area, which gets it through receiveMessage', async ({ page }) => {
  await page.goto('/tasks/task-filler-20');
  await page.locator('test-module-review--areas--body').getByTestId('send').click();
  await expect(page.locator('test-module-review--areas--information').getByTestId('received')).toHaveText('ping from body');
});

test('DS-014 sendTo to an area without a part fails with the cockpit error', async ({ page }) => {
  await page.goto('/tasks/task-filler-20');
  await page.locator('test-module-review--areas--body').getByTestId('send-nowhere').click();
  await expect(page.locator('test-module-review--areas--body').getByTestId('send-failure')).toContainText('no web component for the area "all"');
});

test('DS-015 the drop-down asks for user tasks and cases with the primary filter All and offers no other', async ({ page }) => {
  const modes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/official-api\/gui\/api\/v1\/(usertask|workflow)$/.test(request.url())) modes.push(`${new URL(request.url()).pathname.split('/').pop()}:${request.postDataJSON().mode}`);
  });
  await page.goto('/tasks');
  await expect(page.getByRole('combobox', { name: 'User task' })).toBeVisible();
  await page.getByRole('link', { name: 'Cases' }).click();
  await expect(page.getByRole('combobox', { name: 'Case' })).toBeVisible();
  expect(modes).toEqual(['usertask:All', 'workflow:All']);
  await expect(page.getByLabel(/filter/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /open|in progress|without follow/i })).toHaveCount(0);
});

test('DS-017 the dev shell calls the data entry of the module, draws the component handed over for the name it returns, and shows a note for a name without one', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toHaveText('Review: Review the contract');
  await page.goto('/tasks/task-filler-18');
  await expect(page.getByRole('status')).toContainText('No component was handed over for the web component "test-module-review--unhanded--form"');
  await page.goto('/workflows/case-1');
  await expect(page.locator('test-module-review--case--page')).toHaveCount(1);
});

test('DS-020 a web component name without the prefix of the module is refused with the note of the cockpit, and nothing is drawn', async ({ page }) => {
  await page.goto('/tasks/task-filler-19');
  await expect(page.getByRole('status')).toHaveText(
    'The module test-module named the web component other-module-review--foreign--form, which the cockpit does not accept. A name of this module has to start with test-module-.',
  );
  await expect(page.locator('other-module-review--foreign--form')).toHaveCount(0);
});

test('DS-021 the drop-down is searchable by name, also for entries of the blocks not yet loaded', async ({ page }) => {
  await page.goto('/tasks');
  const combobox = page.getByRole('combobox', { name: 'User task' });
  await combobox.click();
  await combobox.fill('Filler 20');
  await expect(page.getByRole('listbox', { name: 'User task' }).getByRole('option')).toHaveText(['Filler 20']);
  await page.getByRole('option', { name: 'Filler 20', exact: true }).click();
  await expect(page).toHaveURL(/\/tasks\/task-filler-20$/);
});

test('DS-021 a search typed before the first block has come finds the entries of the later blocks too', async ({ page }) => {
  await page.route('**/official-api/gui/api/v1/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto('/tasks');
  const combobox = page.getByRole('combobox', { name: 'User task' });
  await combobox.click();
  await combobox.fill('Filler 20');
  await expect(page.getByRole('option', { name: 'Filler 20', exact: true })).toBeVisible();
});

test('DS-021 the drop-down loads its entries in blocks of 20 and sorts them by createdAt, the newest first', async ({ page }) => {
  const asked: { pageSize: number; pageNumber: number; sort: string; sortAscending: boolean }[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/official-api\/gui\/api\/v1\/usertask$/.test(request.url())) asked.push(request.postDataJSON());
  });
  await page.goto('/tasks');
  await page.getByRole('combobox', { name: 'User task' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('button', { name: 'More' })).toBeHidden();
  expect(asked.map(({ pageSize, pageNumber, sort, sortAscending }) => ({ pageSize, pageNumber, sort, sortAscending }))).toEqual([
    { pageSize: 20, pageNumber: 0, sort: 'createdAt', sortAscending: false },
    { pageSize: 20, pageNumber: 1, sort: 'createdAt', sortAscending: false },
  ]);
});

const startLink = (page: Page, name: string) => page.locator('main').getByRole('link', { name, exact: true });

test('DS-022 the start page leads to each part and each extension point, and offers the choice of the user with "no user"', async ({ page }) => {
  await page.goto('/');
  await expect(startLink(page, 'User tasks')).toHaveAttribute('href', '/tasks');
  await expect(startLink(page, 'Cases')).toHaveAttribute('href', '/workflows');
  await expect(startLink(page, 'Columns of the lists')).toHaveAttribute('href', '/columns');
  await expect(startLink(page, 'Header')).toBeVisible();
  await expect(page.locator('.dev-shell-user option')).toHaveText(['No user', ...defaultUsers.map((user) => user.id)]);
});

test('DS-022 the page of a part has the id of the user task or the case in its address', async ({ page }) => {
  await page.goto('/');
  await startLink(page, 'User tasks').click();
  await choose(page, 'User task', 'Review the contract');
  await expect(page).toHaveURL(/\/tasks\/task-review$/);
  await page.goto('/workflows/case-1');
  await expect(heading(page)).toHaveText('Case: Contract 4711');
});

// The built file: the Angular dev server compiles only the files of its own program, as the shell uses the module host from its build.
const memorySettingsFile = fileURLToPath(new URL('../../bc-module-host/dist/devShell/memorySettings.js', import.meta.url));
const modulesOfStart = (page: Page) => page.locator('main .dev-shell-modules li');

test('DS-023 the settings service of the dev shell keeps the settings in memory only, and calls no settings endpoint', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  await page.goto('/tasks/task-review');
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(page.getByTestId('form-language')).toHaveText('Language de');
  // ng serve serves the bundle of the app only, so the service is tried in Node.
  const { createMemorySettings } = await import(memorySettingsFile);
  const settings = createMemorySettings();
  settings.set('bc:something', { a: 1 });
  const kept = [await settings.get('bc:something'), await settings.get('bc:unknown')];
  expect(kept).toEqual([{ a: 1 }, undefined]);
  expect(requested.filter((path) => /^\/(official-api|dev-shell|gui)\/.*setting/i.test(path))).toEqual([]);
  // Memory only: after a reload nothing is left.
  await page.reload();
  await expect(page.getByTestId('form-language')).toHaveText('Language en');
});

test('DS-024 the start page lists the workflow modules the chosen user sees, and asks again after every change of the user', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Choose a user to see workflow modules.');
  await chooseUser(page, 'john');
  await expect(modulesOfStart(page)).toHaveText(['admin-module', 'risk-module', 'test-module']);
  await chooseUser(page, 'jane');
  await expect(modulesOfStart(page)).toHaveText(['risk-module', 'test-module']);
  await chooseUser(page, 'joe');
  await expect(modulesOfStart(page)).toHaveText(['admin-module', 'test-module']);
  // A user in none of the groups sees no module, not even the one without groups.
  await chooseUser(page, 'mary');
  await expect(modulesOfStart(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('sees no workflow module');
  await chooseUser(page, 'joe');
  await expect(modulesOfStart(page)).toHaveText(['admin-module', 'test-module']);
  await chooseUser(page, 'No user');
  await expect(page.getByRole('status')).toHaveText('Choose a user to see workflow modules.');
  await expect(modulesOfStart(page)).toHaveCount(0);
});

test('DS-024 the start page offers the choice of the workflow module and asks the GUI API through its client', async ({ page }) => {
  const askedForModules = page.waitForRequest((request) => new URL(request.url()).pathname === '/official-api/gui/api/v1/workflow-module');
  await page.goto('/');
  await askedForModules;
  await chooseUser(page, 'jane');
  await expect(page.getByRole('combobox', { name: 'Workflow module' })).toBeVisible();
});

test('DS-024 without a user the start page asks for one, and a user who sees no module is told so, both without an empty drop-down', async ({ page }) => {
  const choiceOfTheModule = page.getByRole('combobox', { name: 'Workflow module' });
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Choose a user to see workflow modules.');
  await expect(choiceOfTheModule).toHaveCount(0);

  await chooseUser(page, 'mary');
  await expect(page.getByRole('status')).toHaveText('The chosen user sees no workflow module.');
  await expect(choiceOfTheModule).toHaveCount(0);
  await expect(modulesOfStart(page)).toHaveCount(0);
});

test('DS-025 the start page lists the pages of devShellPages with their title in the chosen language, and the route draws the component with user and language', async ({ page }) => {
  await page.goto('/');
  await expect(startLink(page, 'Reset the data')).toHaveAttribute('href', '/dev-shell-pages/reset-data');
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(startLink(page, 'Daten zurücksetzen')).toBeVisible();
  // A language the page has no title for falls back to the first language of the cockpit.
  await page.locator('.dev-shell-language').selectOption({ label: 'Français' });
  await expect(startLink(page, 'Reset the data')).toBeVisible();

  await chooseUser(page, 'jane');
  await startLink(page, 'Reset the data').click();
  await expect(page).toHaveURL(/\/dev-shell-pages\/reset-data$/);
  await expect(page.getByTestId('reset-user')).toHaveText('User jane');
  await expect(page.getByTestId('reset-language')).toHaveText('Language fr');
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(page.getByTestId('reset-language')).toHaveText('Language de');
  // Drawn by the dev shell itself, in no shadow root.
  expect(await page.getByTestId('reset-user').evaluate((element) => element.getRootNode() instanceof ShadowRoot)).toBe(false);
});

test('DS-025 an id twice or not a short name stops the dev shell with a note naming the id', async ({ page }) => {
  await page.goto('/refused');
  const note = page.getByRole('alert');
  await expect(note).toContainText('reset-data');
  await expect(note).toContainText('twice');
  await expect(note).toContainText('Not A Name');
  await expect(page.locator('header.dev-shell-bar')).toHaveCount(0);
});

test('DS-026 the columns page shows each column of the first block with its title, path and value drawn by its type', async ({ page }) => {
  await page.goto('/');
  await startLink(page, 'Columns of the lists').click();
  await expect(page).toHaveURL(/\/columns$/);
  const tasks = page.getByTestId('columns-of-user-tasks');
  await expect(tasks.locator('th')).toContainText(['Amount', 'Created', 'Customer']);
  await expect(tasks.locator('th').nth(1)).toContainText('details.amount');
  const reviewRow = tasks.locator('tr', { hasText: 'Review the contract' });
  await expect(reviewRow.locator('td').nth(1)).toHaveText('120');
  await expect(reviewRow.locator('td').nth(2)).toHaveText('1/2/2026');
  const cases = page.getByTestId('columns-of-workflows');
  await expect(cases.locator('tr', { hasText: 'Contract 4711' }).locator('td').nth(1)).toHaveText('Contract 4711');
});

test('DS-026 a path without a value shows a marked empty cell, and a task without columns says so', async ({ page }) => {
  await page.goto('/columns');
  const tasks = page.getByTestId('columns-of-user-tasks');
  await expect(tasks.locator('tr', { hasText: 'Review the contract' }).locator('td.dev-shell-empty-cell')).toHaveCount(1);
  await expect(tasks.locator('tr', { hasText: 'Review the contract' }).locator('td.dev-shell-empty-cell')).toHaveAttribute('title', 'No value at details.custmer');
  await expect(tasks.locator('tr', { hasText: /Filler 1(?!\d)/ })).toContainText('no columns');
  await page.locator('.dev-shell-language').selectOption({ label: 'Deutsch' });
  await expect(tasks.locator('th')).toContainText(['Betrag', 'Erstellt', 'Kunde']);
});
