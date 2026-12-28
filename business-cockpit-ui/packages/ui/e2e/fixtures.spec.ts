import { type Page } from '@playwright/test';
import { answerTheCockpit } from './cockpitAnswers';
import { expect, test } from './fixtures';

// Without an answer to who is logged in the cockpit goes to the login, away from the page the test asks.
const openTheTasks = async (page: Page) => {
  await answerTheCockpit(page, []);
  await page.goto('/tasks');
  await expect(page.getByTestId('menu-button')).toBeVisible();
};

test('FIX-001 a console.error nobody announced fails the test', async ({ page }) => {
  test.fail();
  await page.setContent('<p>x</p>');
  await page.evaluate(() => console.error('nobody expected this'));
});

test('FIX-002 an uncaught error of the page fails the test', async ({ page }) => {
  test.fail();
  await page.setContent('<p>x</p>');
  await page.evaluate(() => void setTimeout(() => { throw new Error('thrown on the page'); }));
  await page.waitForTimeout(200);
});

test('FIX-003 an announced console.error passes and is not printed by the dev server, and the browser lines about error statuses do not count', async ({ page, expectConsoleError }) => {
  expectConsoleError(/provoked on purpose/);
  await openTheTasks(page);
  await page.evaluate(() => console.error('provoked on purpose'));
  await page.route('**/gui/api/v1/nowhere-at-all', (route) => route.fulfill({ status: 404 }));
  await page.evaluate(() => fetch('/gui/api/v1/nowhere-at-all'));
});

test('FIX-004 a request for the list of modules which the spec does not answer gets an empty list', async ({ page }) => {
  await openTheTasks(page);
  const answer = await page.evaluate(() => fetch('/gui/api/v1/workflow-module').then((response) => response.json()));
  expect(answer).toEqual({ modules: [] });
});

test('FIX-005 a route of the spec wins over the default', async ({ page }) => {
  await page.route('**/gui/api/v1/workflow-module', (route) => route.fulfill({ json: { modules: [{ id: 'm', version: 1 }] } }));
  await openTheTasks(page);
  const answer = await page.evaluate(() => fetch('/gui/api/v1/workflow-module').then((response) => response.json()));
  expect(answer.modules).toHaveLength(1);
});
