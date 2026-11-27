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
