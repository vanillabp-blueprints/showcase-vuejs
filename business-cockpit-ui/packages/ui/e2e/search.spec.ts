import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, rowsOf, task, toolbarOf } from './cockpitAnswers';

type Query = { path?: string; query: string; caseInsensitive?: boolean };
type Asked = { listed: { searchQueries?: Query[] }[]; suggested: { at: number; query: string; body: { searchQueries?: Query[] } }[] };

// Over the answers of the cockpit, the test records what the list asks the server for.
const recordWhatIsAsked = async (page: Page, words: { item: string; count: number }[] = []) => {
  await answerTheCockpit(page, [task('one')]);
  const asked: Asked = { listed: [], suggested: [] };
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask\?/, (route) => {
    const url = new URL(route.request().url());
    asked.suggested.push({ at: Date.now(), query: url.searchParams.get('query') ?? '', body: route.request().postDataJSON() ?? {} });
    return route.fulfill({ json: { result: words } });
  });
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    asked.listed.push(route.request().postDataJSON());
    return route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 1, totalPages: 1 }, userTasks: [task('one')] } });
  });
  return asked;
};

const searchFieldOf = (page: Page) => toolbarOf(page).getByRole('textbox', { name: 'Search' });
const lastListed = (asked: Asked) => asked.listed[asked.listed.length - 1];

test('SRCH-001 a full-text search in both lists, an x button clears it', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  for (const list of ['/tasks', '/my-tasks']) {
    await page.goto(list);
    await expect(rowsOf(page)).toHaveCount(1);
    await expect(searchFieldOf(page)).toBeVisible();
  }
  await searchFieldOf(page).fill('Meier');
  await searchFieldOf(page).press('Enter');
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ query: 'Meier', caseInsensitive: true }]);
  await toolbarOf(page).getByRole('button', { name: 'Clear' }).click();
  await expect(searchFieldOf(page)).toHaveValue('');
  await expect.poll(() => lastListed(asked).searchQueries ?? []).toEqual([]);
});

test('SRCH-002 suggestions are asked from three characters, 300 ms after the last key', async ({ page }) => {
  const asked = await recordWhatIsAsked(page, [{ item: 'Meier', count: 3 }]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await searchFieldOf(page).pressSequentially('Me');
  await page.waitForTimeout(700);
  expect(asked.suggested).toEqual([]);
  const lastKeyAt = Date.now();
  await searchFieldOf(page).pressSequentially('i');
  await expect.poll(() => asked.suggested.length).toBe(1);
  expect(asked.suggested[0].at - lastKeyAt).toBeGreaterThanOrEqual(280);
  expect(asked.suggested[0].query).toBe('Mei');
});

test('SRCH-003 at most 20 suggestions, in the order of the server; a click takes one', async ({ page }) => {
  const words = Array.from({ length: 21 }, (_, index) => ({ item: `word${String(index).padStart(2, '0')}`, count: 100 - index }));
  const asked = await recordWhatIsAsked(page, words);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await searchFieldOf(page).fill('wor');
  const suggestions = page.getByRole('option');
  await expect(suggestions).toHaveCount(20);
  await expect(suggestions.first()).toHaveText('word00');
  await expect(suggestions.last()).toHaveText('word19');
  await suggestions.nth(2).click();
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ query: 'word02', caseInsensitive: true }]);
});

test('SRCH-004 the input goes to the server as typed, not escaped', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await searchFieldOf(page).fill('a.(b');
  await searchFieldOf(page).press('Enter');
  await expect.poll(() => lastListed(asked).searchQueries?.[0]?.query).toBe('a.(b');
});

const filterColumn = async (page: Page, column: string, term: string) => {
  await page.locator(`th[data-column="${column}"]`).getByRole('button', { name: 'Filter' }).click();
  const input = page.locator('.v-overlay--active').getByRole('textbox', { name: 'Filter' });
  await input.fill(term);
  await input.press('Enter');
  await expect(page.locator('.v-menu')).toHaveCount(0);
};

test('SRCH-005 a filter per column, set and removed, one per path', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await filterColumn(page, 'title', 'x');
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ path: 'title.en', query: 'x', caseInsensitive: true }]);
  await filterColumn(page, 'businessId', 'B-1');
  await filterColumn(page, 'title', 'y');
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([
    { path: 'businessId', query: 'B-1', caseInsensitive: true },
    { path: 'title.en', query: 'y', caseInsensitive: true },
  ]);
  await filterColumn(page, 'title', '');
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ path: 'businessId', query: 'B-1', caseInsensitive: true }]);
});

test('SRCH-006 a button resets all searches and filters', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await searchFieldOf(page).fill('abc');
  await searchFieldOf(page).press('Enter');
  await filterColumn(page, 'title', 'x');
  await expect.poll(() => lastListed(asked).searchQueries?.length).toBe(2);
  await toolbarOf(page).getByRole('button', { name: 'Reset searches and filters' }).click();
  await expect(searchFieldOf(page)).toHaveValue('');
  await expect.poll(() => lastListed(asked).searchQueries ?? []).toEqual([]);
});
