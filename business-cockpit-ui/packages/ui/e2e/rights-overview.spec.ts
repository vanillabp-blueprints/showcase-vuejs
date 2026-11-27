import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit } from './cockpitAnswers';

type Entry = { group: string; givenByOrganisation: boolean; targets: string[] };
type Hierarchy = { givenByOrganisation: string[]; modules: { workflowModuleId: string; entries: Entry[] }[] };

const orders: Hierarchy = {
  givenByOrganisation: ['AccountManagement'],
  modules: [{
    workflowModuleId: 'orders',
    entries: [
      { group: 'AccountManagement', givenByOrganisation: true, targets: ['Orders.Cancel', 'User'] },
      { group: 'User', givenByOrganisation: false, targets: ['Orders.View'] },
    ],
  }],
};

const open = async (page: Page, answer: Hierarchy | number, german = false) => {
  await answerTheCockpit(page, []);
  if (german) await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ json: 'de' }));
  const asked: string[] = [];
  await page.route('**/gui/api/v1/app/current-user/group-hierarchy', async (route) => {
    asked.push(route.request().url());
    await new Promise((resolve) => setTimeout(resolve, 300));
    return typeof answer === 'number' ? route.fulfill({ status: answer }) : route.fulfill({ json: answer });
  });
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  return asked;
};

const overview = (page: Page) => page.getByTestId('rights-overview');
const rowsOf = (page: Page, table = 0) =>
  overview(page).locator('table').nth(table).locator('tbody tr').evaluateAll((rows) =>
    rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim())));

test('NAV-019 the overview opens on the first mouse-over only, shows Loading, lets the mouse in and closes when the mouse leaves', async ({ page }) => {
  const asked = await open(page, orders);
  expect(asked).toHaveLength(0);

  await page.getByTestId('user-short-name').hover();
  await expect(overview(page)).toContainText('Loading …');
  await expect(overview(page).getByRole('heading', { name: 'Roles and rights' })).toBeVisible();

  const name = await page.getByTestId('user-short-name').boundingBox();
  const box = await overview(page).boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
  expect(Math.abs(box!.x + box!.width - (name!.x + name!.width))).toBeLessThan(2);
  expect(box!.height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.7);

  await overview(page).hover();
  await expect(overview(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(overview(page)).toBeHidden();

  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(overview(page)).toBeHidden();
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toBeVisible();
  expect(asked).toHaveLength(1);
});

test('NAV-019 a long overview scrolls inside and is at most two thirds of the window high', async ({ page }) => {
  const many = Array.from({ length: 40 }, (_, index) => `Orders.Right${String(index).padStart(2, '0')}`);
  await open(page, { givenByOrganisation: ['Boss'], modules: [{ workflowModuleId: 'orders', entries: [{ group: 'Boss', givenByOrganisation: true, targets: many }] }] });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toBeVisible();
  const height = (await overview(page).boundingBox())!.height;
  expect(height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.7);
  expect(await overview(page).evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
});

test('NAV-020 NAV-021 each module has a table of name, kind and given by, roles before rights, each in alphabetical order', async ({ page }) => {
  await open(page, orders);
  await page.getByTestId('user-short-name').hover();

  await expect(overview(page).getByRole('heading', { name: 'orders' })).toBeVisible();
  await expect(overview(page).getByRole('columnheader')).toHaveText(['Name', 'Kind', 'Given by']);
  expect(await rowsOf(page)).toEqual([
    ['AccountManagement', 'Role', 'Organisation'],
    ['User', 'Role', 'AccountManagement'],
    ['Orders.Cancel', 'Right', 'AccountManagement'],
    ['Orders.View', 'Right', 'User'],
  ]);
});

test('NAV-021 a target the identity provider also gives shows once, as a role of the organisation', async ({ page }) => {
  await open(page, {
    givenByOrganisation: ['AccountManagement', 'User'],
    modules: [{ workflowModuleId: 'orders', entries: [
      { group: 'AccountManagement', givenByOrganisation: true, targets: ['User'] },
      { group: 'User', givenByOrganisation: true, targets: ['Orders.View'] },
    ] }],
  });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toBeVisible();
  expect(await rowsOf(page)).toEqual([
    ['AccountManagement', 'Role', 'Organisation'],
    ['User', 'Role', 'Organisation'],
    ['Orders.View', 'Right', 'User'],
  ]);
});

test('NAV-022 with no module the groups of the organisation show in one table without heading as roles', async ({ page }) => {
  await open(page, { givenByOrganisation: ['Zeta', 'Alpha'], modules: [] });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toHaveCount(1);
  await expect(overview(page).getByRole('heading', { level: 3 })).toHaveCount(0);
  expect(await rowsOf(page)).toEqual([['Alpha', 'Role', 'Organisation'], ['Zeta', 'Role', 'Organisation']]);
  await expect(overview(page)).not.toContainText('No roles or rights are known.');
});

test('NAV-022 a module with no entry of the user is left out', async ({ page }) => {
  await open(page, { givenByOrganisation: ['Alpha'], modules: [{ workflowModuleId: 'billing', entries: [] }] });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toHaveCount(1);
  await expect(overview(page).getByRole('heading', { name: 'billing' })).toHaveCount(0);
});

test('NAV-022 a failed request and an empty answer say that no roles or rights are known', async ({ page }) => {
  await open(page, 500);
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page)).toContainText('No roles or rights are known.');
  await expect(overview(page).locator('table')).toHaveCount(0);
});

test('NAV-022 an answer with neither module nor group says that no roles or rights are known', async ({ page }) => {
  await open(page, { givenByOrganisation: [], modules: [] });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page)).toContainText('No roles or rights are known.');
});

test('NAV-027 the head shows the badge of the user as the menu does', async ({ page }) => {
  await open(page, orders);
  await page.getByTestId('user-short-name').hover();
  const badge = overview(page).getByTestId('rights-badge');
  await expect(badge).toHaveText('CC');
  expect(await badge.evaluate((element) => getComputedStyle(element).borderRadius)).toMatch(/50%|9999px|999px/);
});

test('NAV-030 a target from two groups has a row for each, a group of another module has its row only where it is given', async ({ page }) => {
  await open(page, {
    givenByOrganisation: ['AccountManagement', 'Clerks'],
    modules: [
      { workflowModuleId: 'billing', entries: [
        { group: 'Clerks', givenByOrganisation: true, targets: ['Orders.View'] },
        { group: 'User', givenByOrganisation: false, targets: ['Billing.Read'] },
      ] },
      { workflowModuleId: 'orders', entries: [
        { group: 'AccountManagement', givenByOrganisation: true, targets: ['User'] },
        { group: 'User', givenByOrganisation: false, targets: ['Orders.View'] },
      ] },
    ],
  });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toHaveCount(2);
  expect(await rowsOf(page, 0)).toEqual([
    ['Clerks', 'Role', 'Organisation'],
    ['Billing.Read', 'Right', 'User'],
    ['Orders.View', 'Right', 'Clerks'],
  ]);
  expect(await rowsOf(page, 1)).toEqual([
    ['AccountManagement', 'Role', 'Organisation'],
    ['User', 'Role', 'AccountManagement'],
    ['Orders.View', 'Right', 'User'],
  ]);
});

test('NAV-030 the names stay as they are, the title, the sentence, the columns and the kinds are translated', async ({ page }) => {
  await open(page, orders, true);
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).getByRole('heading', { name: 'Rollen und Rechte' })).toBeVisible();
  await expect(overview(page)).toContainText('Die Organisation gibt Ihnen Rollen.');
  await expect(overview(page).getByRole('columnheader')).toHaveText(['Name', 'Art', 'Vergeben durch']);
  expect(await rowsOf(page)).toEqual([
    ['AccountManagement', 'Rolle', 'Organisation'],
    ['User', 'Rolle', 'AccountManagement'],
    ['Orders.Cancel', 'Recht', 'AccountManagement'],
    ['Orders.View', 'Recht', 'User'],
  ]);
});

test('NAV-035 the overview opens when the name gets the focus, the focus moves into it, Escape closes it and returns the focus', async ({ page }) => {
  await open(page, orders);
  await page.getByTestId('user-short-name').focus();
  await expect(overview(page).locator('table')).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(overview(page)).toBeFocused();
  await expect(overview(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(overview(page)).toBeHidden();
  await expect(page.getByTestId('user-short-name')).toBeFocused();
});

test('NAV-035 the overview closes when the focus leaves both the name and the overview', async ({ page }) => {
  await open(page, orders);
  await page.getByTestId('user-short-name').focus();
  await expect(overview(page).locator('table')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(overview(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(overview(page)).toBeHidden();
  // The menu gives the focus back to the name as it closes, which must not open the overview again.
  await page.waitForTimeout(500);
  await expect(overview(page)).toBeHidden();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('NAV-035 a tap on the name opens and closes the overview and a tap outside closes it', async ({ page }) => {
    await open(page, orders);
    await page.getByTestId('user-short-name').tap();
    await expect(overview(page).locator('table')).toBeVisible();
    await page.getByTestId('user-short-name').tap();
    await expect(overview(page)).toBeHidden();
    await page.getByTestId('user-short-name').tap();
    await expect(overview(page).locator('table')).toBeVisible();
    await page.touchscreen.tap(5, 300);
    await expect(overview(page)).toBeHidden();
  });
});

test('NAV-036 a group of the organisation has its row in every module with an entry for it, one without an entry stands in a first table', async ({ page }) => {
  await open(page, {
    givenByOrganisation: ['Clerks', 'Visitors'],
    modules: [
      { workflowModuleId: 'billing', entries: [{ group: 'Clerks', givenByOrganisation: true, targets: ['Billing.Read'] }] },
      { workflowModuleId: 'orders', entries: [{ group: 'Clerks', givenByOrganisation: true, targets: ['Orders.View'] }] },
    ],
  });
  await page.getByTestId('user-short-name').hover();
  await expect(overview(page).locator('table')).toHaveCount(3);
  expect(await rowsOf(page, 0)).toEqual([['Visitors', 'Role', 'Organisation']]);
  expect(await rowsOf(page, 1)).toEqual([['Clerks', 'Role', 'Organisation'], ['Billing.Read', 'Right', 'Clerks']]);
  expect(await rowsOf(page, 2)).toEqual([['Clerks', 'Role', 'Organisation'], ['Orders.View', 'Right', 'Clerks']]);
});
