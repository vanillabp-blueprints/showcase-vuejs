import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { THEME_TOKENS } from '@acme/bc-types';
import { answerTheCockpit } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';
import { names } from '../../../e2e/modules/react-module/src/names.js';

const openTheCockpit = async (page: Page, modules: string[] = ['react-module']) => {
  await answerTheCockpit(page, []);
  const { asked } = await serveTheModules(page, modules);
  await page.goto('/tasks');
  return { asked };
};

const headerParts = (page: Page) => page.getByTestId('header-parts').locator('> *');

// What a part does through the helper of the kit: one request, the answers on the same element.
const askFrom = (page: Page, action: string, args: object = {}) =>
  page.evaluate(([name, parameters]) => new Promise<unknown>((resolve) => {
    const target = document.querySelector('[data-testid="header-parts"] > *')!;
    target.addEventListener('bc-response', (event) => resolve((event as CustomEvent).detail));
    target.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action: name, args: parameters } }));
  }), [action, args] as [string, object]);

const openADialog = async (page: Page) => {
  await headerParts(page).first().locator('button').click();
  await expect(page.locator('.dialog-place > *')).toBeVisible();
};

test('EXT-012 the header shows the parts of every test module which names a Header, and none of the others', async ({ page }) => {
  await openTheCockpit(page, ['react-module', 'vue-module', 'angular-module']);

  await expect(headerParts(page)).toHaveCount(2);
  const seen = await headerParts(page).evaluateAll((elements) => elements.map((element) => element.shadowRoot?.querySelector('div')?.textContent?.trim()));
  expect(seen.sort()).toEqual(['Onboarding open', 'Start ride']);
});

test('EXT-013 the theme reaches the shadow DOM of a part as the custom properties of the types library', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerParts(page)).toHaveCount(1);

  const values = await headerParts(page).first().evaluate((element, tokens) => {
    const inside = element.shadowRoot!.querySelector('button')!;
    return tokens.map((token) => [token, getComputedStyle(inside).getPropertyValue(token).trim(), getComputedStyle(document.documentElement).getPropertyValue(token).trim()]);
  }, [...THEME_TOKENS]);

  for (const [token, inside, root] of values) {
    expect(root, `${token} on the root`).not.toBe('');
    expect(inside, `${token} in the shadow DOM`).toBe(root);
  }
});

test('EXT-014 a change of the language sets language on every visible web component', async ({ page }) => {
  await openTheCockpit(page, ['react-module', 'angular-module']);
  await expect(headerParts(page)).toHaveCount(2);

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Deutsch' }).click();

  const languages = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="header-parts"] > *')].map((element) => (element as HTMLElement & { language: string }).language));
  expect(languages).toEqual(['de', 'de']);
});

test('EXT-018 a part opens a modal dialog and the promise resolves with what the dialog closed with', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerParts(page)).toHaveCount(1);
  const answer = page.evaluate(() => new Promise<unknown>((resolve) => {
    const target = document.querySelector('[data-testid="header-parts"] > *')!;
    const element = target.localName;
    target.addEventListener('bc-response', (event) => (event as CustomEvent).detail.requestId === 'open' && resolve((event as CustomEvent).detail));
    target.dispatchEvent(new CustomEvent('bc-request', {
      detail: { requestId: 'open', action: 'cockpit.openDialog', args: { entry: 'HeaderElements', element, data: { a: 1 } } },
    }));
  }));
  const dialog = page.locator('.dialog-place > *');
  await expect(dialog).toBeVisible();

  const closed = await page.evaluate(() => new Promise<unknown>((resolve) => {
    const target = document.querySelector('.dialog-place > *')!;
    target.addEventListener('bc-response', (event) => resolve((event as CustomEvent).detail));
    target.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'close', action: 'cockpit.closeDialog', args: { result: { chosen: 'yes' } } } }));
  }));

  expect(closed).toEqual({ requestId: 'close', ok: true });
  expect(await answer).toEqual({ requestId: 'open', ok: true, result: { chosen: 'yes' } });
  await expect(dialog).toHaveCount(0);
});

test('EXT-023 a toast has the look of its level, a sticky one stays until clicked away, any other goes away by itself', async ({ page }) => {
  await openTheCockpit(page);
  await expect(headerParts(page)).toHaveCount(1);

  const colours: Record<string, string> = {};
  for (const level of ['info', 'success', 'warning', 'error']) {
    await askFrom(page, 'cockpit.showNotification', { level, text: `Level ${level}`, sticky: true });
    const toast = page.getByTestId(`toast-${level}`).locator('.v-snackbar__wrapper');
    await expect(toast).toContainText(`Level ${level}`);
    colours[level] = await toast.evaluate((element) => getComputedStyle(element).backgroundColor);
  }
  expect(new Set(Object.values(colours)).size).toBe(4);

  await page.getByTestId('toast-text-info').click();
  await expect(page.getByTestId('toast-info')).toBeHidden();
  await expect(page.getByTestId('toast-error')).toBeVisible();

  await askFrom(page, 'cockpit.showNotification', { level: 'success', text: 'Fades' });
  await expect(page.getByTestId('toast-text-success').filter({ hasText: 'Fades' })).toBeVisible();
  await expect(page.getByTestId('toast-text-success').filter({ hasText: 'Fades' })).toBeHidden({ timeout: 8000 });
});

test('EXT-060 a toast lies above an open modal dialog, and a sticky one can be clicked away while the dialog is open', async ({ page }) => {
  await openTheCockpit(page);
  await openADialog(page);

  await askFrom(page, 'cockpit.showNotification', { level: 'error', text: 'Above', sticky: true });

  const text = page.getByTestId('toast-text-error');
  await expect(text).toBeVisible();
  const topmost = await text.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return element.contains(hit);
  });
  expect(topmost).toBe(true);
  await text.click();
  await expect(page.getByTestId('toast-error')).toBeHidden();
  await expect(page.locator('.dialog-place > *')).toBeVisible();
});

test('EXT-039 openDialog with element and entry loads that entry when it is not loaded yet, waits for the web component and shows it', async ({ page }) => {
  const { asked } = await openTheCockpit(page);
  await expect(headerParts(page)).toHaveCount(1);
  expect(asked.some((path) => path.includes('RidePage'))).toBe(false);

  const answer = askFrom(page, 'cockpit.openDialog', { entry: 'RidePage', element: names.workflow('TaxiRide', 'page'), data: {} });

  const dialog = page.locator('.dialog-place > *');
  await expect(dialog).toBeVisible();
  expect(asked.some((path) => path.includes('RidePage'))).toBe(true);
  await expect(dialog).toHaveJSProperty('localName', names.workflow('TaxiRide', 'page'));
  await expect(dialog.locator('p')).toHaveText(/Ride of/);
  await page.evaluate(() => document.querySelector('.dialog-place > *')!.dispatchEvent(
    new CustomEvent('bc-request', { detail: { requestId: 'c', action: 'cockpit.closeDialog', args: {} } })));
  await answer;
});

test('EXT-042 closeDialog is answered before the web component leaves the page, so the promise resolves and does not fail with DISCONNECTED', async ({ page }) => {
  await openTheCockpit(page);
  await openADialog(page);

  const order = await page.evaluate(() => new Promise<string[]>((resolve) => {
    const dialog = document.querySelector('.dialog-place > *')!;
    const seen: string[] = [];
    dialog.addEventListener('bc-response', (event) => {
      seen.push(`answer ${JSON.stringify((event as CustomEvent).detail)} while ${dialog.isConnected ? 'connected' : 'removed'}`);
      setTimeout(() => resolve(seen), 300);
    });
    dialog.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'close', action: 'cockpit.closeDialog', args: {} } }));
  }));

  expect(order).toEqual(['answer {"requestId":"close","ok":true} while connected']);
  await expect(page.locator('.dialog-place > *')).toHaveCount(0);
});
