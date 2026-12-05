import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dateFormatterOf, numberFormatterOf } from '../src/formatting';

const clara = { id: 'clara.clerk', display: 'Clara Clerk', groups: [] };
const bigCount = 1234567;

const answerTheCockpit = async (page: Page) => {
  await page.route('**/gui/api/v1/app/info', (route) =>
    route.fulfill({ json: { titleShort: 'Cockpit', titleLong: 'Business Cockpit', version: '1.0.0', additionalProperties: { languages: 'en,de,fr,es' } } }));
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ json: clara }));
  for (const countPath of ['usertask', 'workflow', 'current-user/usertask']) {
    await page.route(`**/gui/api/v1/${countPath}/count`, (route) =>
      route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', counts: [{ key: 'toggle', count: bigCount }] } }));
  }
  await page.route('**/gui/api/v1/updates', () => new Promise(() => undefined));
};

test('I18N-005 the counts of the header follow the chosen language, also after a switch', async ({ page }) => {
  await answerTheCockpit(page);
  await page.goto('/');
  const toggle = page.getByTestId('list-toggle');

  await expect(toggle).toContainText('Cases (1,234,567)');
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(toggle).toContainText('Vorgänge (1.234.567)');
});

test('I18N-005 numbers and dates are formatted for the language', () => {
  expect(numberFormatterOf('en').format(bigCount)).toBe('1,234,567');
  expect(numberFormatterOf('de').format(bigCount)).toBe('1.234.567');
  expect(numberFormatterOf('de')).toBe(numberFormatterOf('de'));
  const day = new Date(Date.UTC(2026, 2, 5, 12));
  expect(dateFormatterOf('en').format(day)).toContain('3/5/2026');
  expect(dateFormatterOf('de').format(day)).toContain('5.3.2026');
});

test('I18N-007 the counts of the status line follow the chosen language, also after a switch', async ({ page }) => {
  await answerTheCockpit(page);
  await page.route('**/gui/api/v1/usertask', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 0, totalPages: 0 }, userTasks: [] } }));
  await page.goto('/tasks');
  const statusLine = page.getByTestId('status-line');

  await expect(statusLine).toContainText('Open (1,234,567)');
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(statusLine).toContainText('(1.234.567)');
});
