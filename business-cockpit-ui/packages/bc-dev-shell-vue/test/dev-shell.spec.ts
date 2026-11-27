import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const reviewFormFile = fileURLToPath(new URL('../test-app/module/ReviewForm.vue', import.meta.url));
const heading = (page: import('@playwright/test').Page) => page.getByTestId('form-heading');

test('DS-003 the dev shell shows the user task the simulator reports, not sample data', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(heading(page)).toHaveText('Review: Review the contract');
  await expect(page.getByTestId('form-amount')).toHaveText('Amount 120');
});

test('DS-003 the drop-down lists the user tasks of the simulator, newest first, in blocks of 20', async ({ page }) => {
  await page.goto('/tasks');
  const select = page.getByLabel('User task');
  await expect(select.locator('option')).toHaveCount(1 + 20);
  await expect(select.locator('option').nth(1)).toHaveText('Approve the contract');
  await expect(select.locator('option').nth(2)).toHaveText('Review the contract');
  await page.getByRole('button', { name: 'More' }).click();
  await expect(select.locator('option')).toHaveCount(1 + 22);
  await expect(page.getByRole('button', { name: 'More' })).toBeHidden();
});

test('DS-004 the dev shell switches between user tasks, and between user tasks and cases', async ({ page }) => {
  await page.goto('/tasks');
  await expect(page.getByLabel('User task').locator('option').nth(1)).toHaveText('Approve the contract');
  await page.getByLabel('User task').selectOption({ label: 'Review the contract' });
  await expect(page).toHaveURL(/\/tasks\/task-review$/);
  await expect(heading(page)).toHaveText('Review: Review the contract');

  await page.getByLabel('User task').selectOption({ label: 'Approve the contract' });
  await expect(page).toHaveURL(/\/tasks\/task-approve$/);
  await expect(heading(page)).toHaveText('Approve: Approve the contract');

  await page.getByRole('link', { name: 'Cases' }).click();
  await expect(page).toHaveURL(/\/workflows$/);
  await page.getByLabel('Case').selectOption({ label: 'Contract 4711' });
  await expect(page).toHaveURL(/\/workflows\/case-1$/);
  await expect(heading(page)).toHaveText('Case: Contract 4711');
});

test('DS-004 a user task without a form of the module gets a note, not a blank page', async ({ page }) => {
  await page.goto('/tasks/task-filler-1');
  await expect(page.getByRole('status')).toContainText('has no form for this user task');
});

test('DS-002 the component is drawn in a web component with a shadow root, imported from its source file', async ({ page }) => {
  await page.goto('/tasks/task-review');
  const host = page.locator('test-module-review--review-document--form');
  await expect(host).toHaveCount(1);
  expect(await host.evaluate((element) => element.shadowRoot?.mode)).toBe('open');
  expect(await page.evaluate(() => import('/module/ReviewForm.vue').then((module) => typeof module.default))).toBe('object');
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

    writeFileSync(reviewFormFile, original.replace('Review: {{', 'Reviewing: {{'));

    await expect(heading(page)).toHaveText('Reviewing: Review the contract');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  });
});

test('DS-005 the page of a user task has the header and the areas of the cockpit, and the theme of the design system', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/tasks/task-filler-20');
  await expect(page.locator('header.v-app-bar').getByRole('link', { name: 'User tasks' })).toBeVisible();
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
});

test('DS-005 the page of a case has the same header and areas', async ({ page }) => {
  await page.goto('/workflows/case-1');
  await expect(page.locator('header.v-app-bar')).toBeVisible();
  await expect(page.getByTestId('case-page').locator('[data-area="all"] > test-module-review--case--page')).toHaveCount(1);
});

test('DS-006 a toast of showNotification is shown in its level, and a sticky one stays until it is clicked away', async ({ page }) => {
  await page.clock.install();
  await page.goto('/tasks/task-review');
  await page.getByTestId('notify').click();
  await page.getByTestId('notify-sticky').click();
  const saved = page.locator('.v-snackbar', { hasText: 'Saved' });
  const sticky = page.locator('.v-snackbar', { hasText: 'Look here' });
  await expect(saved).toBeVisible();
  await expect(saved.locator('.v-snackbar__wrapper')).toHaveClass(/bg-success/);
  await expect(sticky.locator('.v-snackbar__wrapper')).toHaveClass(/bg-warning/);
  await page.clock.fastForward(10_000);
  await expect(saved).toHaveCount(0);
  await expect(sticky).toBeVisible();
  await sticky.getByText('Look here').click();
  await expect(sticky).toHaveCount(0);
});

test('DS-027 openDialog shows the component of its element in a modal dialog, closeDialog resolves openDialog with the result', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('open-dialog').click();
  const dialog = page.locator('.v-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('test-module-review--confirm--dialog')).toHaveCount(1);
  expect(await dialog.locator('test-module-review--confirm--dialog').evaluate((element) => element.shadowRoot?.textContent)).toContain('Sign it?');
  // A modal dialog takes the clicks away from the page below it.
  await expect(page.getByTestId('form-heading').click({ trial: true, timeout: 500 })).rejects.toThrow();
  await dialog.locator('test-module-review--confirm--dialog').getByTestId('dialog-yes').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveText('done yes');
});

test('DS-007 the developer chooses the language, and the part gets it', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await expect(page.getByTestId('form-language')).toHaveText('Language en');
  await page.locator('.dev-shell-language').click();
  await expect(page.locator('.v-list').getByRole('option')).toHaveText(['English', 'Deutsch', 'Français', 'Español']);
  await page.getByRole('option', { name: 'Deutsch' }).click();
  await expect(page.getByTestId('form-language')).toHaveText('Language de');
});

test('DS-008 a function the simulator does not answer says so in a toast and still resolves', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('claim').click();
  await expect(page.locator('.v-snackbar', { hasText: 'The simulator does not answer "userTask.claim"' })).toBeVisible();
  await expect(page.getByTestId('outcome')).toHaveText('done undefined');
});

test('DS-008 an action the dev shell does not know is refused with its name, and a toast tells the developer', async ({ page }) => {
  await page.goto('/tasks/task-review');
  await page.getByTestId('unknown').click();
  await expect(page.getByTestId('outcome')).toHaveText('The dev shell does not do the action "cockpit.somethingElse".');
  await expect(page.locator('.v-snackbar', { hasText: 'cockpit.somethingElse' })).toBeVisible();
});

test('DS-009 getUserTasks returns the user tasks of the case, from the simulator', async ({ page }) => {
  await page.goto('/workflows/case-1');
  await expect(page.getByTestId('case-task')).toHaveText(['Approve the contract', 'Review the contract']);
});
