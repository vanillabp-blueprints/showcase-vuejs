import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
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

type Sorted = { sort?: string; sortAscending?: boolean; initialTimestamp?: string };
const headerOf = (page: Page, column: string) => page.locator(`th[data-column="${column}"]`);
const sortOn = (page: Page, column: string, name: string) => headerOf(page, column).getByRole('button', { name, exact: true }).click();
const lastSort = (asked: Asked) => {
  const { sort, sortAscending } = lastListed(asked) as Sorted;
  return { sort, sortAscending };
};

test('SRCH-007 a click sorts, a second turns the direction, a third goes back to the default', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await sortOn(page, 'businessId', 'Business ID');
  await expect.poll(() => lastSort(asked)).toEqual({ sort: 'businessId', sortAscending: true });
  await expect(headerOf(page, 'businessId')).toHaveAttribute('aria-sort', 'ascending');
  await sortOn(page, 'businessId', 'Business ID');
  await expect.poll(() => lastSort(asked)).toEqual({ sort: 'businessId', sortAscending: false });
  await expect(headerOf(page, 'businessId')).toHaveAttribute('aria-sort', 'descending');
  await sortOn(page, 'businessId', 'Business ID');
  await expect.poll(() => lastSort(asked)).toEqual({ sort: undefined, sortAscending: undefined });
  await expect(headerOf(page, 'businessId')).not.toHaveAttribute('aria-sort', /ascending|descending/);
  await sortOn(page, 'title', 'Title');
  await sortOn(page, 'dueDate', 'Due');
  await expect.poll(() => lastSort(asked)).toEqual({ sort: 'dueDate', sortAscending: true });
  await expect(headerOf(page, 'title')).not.toHaveAttribute('aria-sort', /ascending|descending/);
});

test('SRCH-008 a text per language sorts by its language, a person by sort name and id', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await sortOn(page, 'title', 'Title');
  await expect.poll(() => lastSort(asked).sort).toBe('title.en');
  await sortOn(page, 'workflowTitle', 'Case kind');
  await expect.poll(() => lastSort(asked).sort).toBe('workflowTitle.en');
  await sortOn(page, 'assignee', 'Assignee');
  await expect.poll(() => lastSort(asked).sort).toBe('assignee.sort,assignee.id');
});

test('SRCH-009 only sortable columns offer sorting, only filterable columns offer a filter', async ({ page }) => {
  await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(headerOf(page, 'title').getByRole('button', { name: 'Title', exact: true })).toBeVisible();
  await expect(headerOf(page, 'candidateUsers').getByRole('button')).toHaveCount(0);
  await expect(headerOf(page, 'id').getByRole('button')).toHaveCount(0);
  await expect(headerOf(page, 'dueDate').getByRole('button', { name: 'Due', exact: true })).toBeVisible();
  await expect(headerOf(page, 'dueDate').getByRole('button', { name: 'Filter' })).toHaveCount(0);
  await expect(headerOf(page, 'assignee').getByRole('button', { name: 'Filter' })).toHaveCount(0);
  await expect(headerOf(page, 'title').getByRole('button', { name: 'Filter' })).toHaveCount(1);
});

test('SRCH-026 the search ignores case; a click takes a suggestion, Enter takes the input', async ({ page }) => {
  const asked = await recordWhatIsAsked(page, [{ item: 'Meier', count: 3 }]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await searchFieldOf(page).fill('mEI');
  await page.getByRole('option', { name: 'Meier' }).click();
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ query: 'Meier', caseInsensitive: true }]);
  await searchFieldOf(page).fill('mEIer');
  await searchFieldOf(page).press('Enter');
  await expect.poll(() => lastListed(asked).searchQueries).toEqual([{ query: 'mEIer', caseInsensitive: true }]);
});

test('SRCH-027 a new sort or a new search loads the list again, without the old start timestamp', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const loaded = asked.listed.length;
  await sortOn(page, 'title', 'Title');
  await expect.poll(() => asked.listed.length).toBe(loaded + 1);
  await searchFieldOf(page).fill('abc');
  await searchFieldOf(page).press('Enter');
  await expect.poll(() => asked.listed.length).toBe(loaded + 2);
  for (const request of asked.listed.slice(loaded)) expect((request as Sorted).initialTimestamp).toBeUndefined();
});

test('SRCH-033 the search stands after the tools and takes the rest of the toolbar', async ({ page }) => {
  await recordWhatIsAsked(page);
  for (const list of ['/tasks', '/my-tasks']) {
    await page.goto(list);
    await expect(rowsOf(page)).toHaveCount(1);
    const toolbar = (await toolbarOf(page).boundingBox())!;
    const field = (await searchFieldOf(page).locator('xpath=ancestor::div[contains(@class,"v-input")][1]').boundingBox())!;
    const lastTool = (await toolbarOf(page).getByRole('button', { name: 'Reset searches and filters' }).boundingBox())!;
    expect(field.x).toBeGreaterThanOrEqual(lastTool.x + lastTool.width);
    expect(toolbar.x + toolbar.width - (field.x + field.width)).toBeLessThanOrEqual(16);
  }
});

test('SRCH-034 a sort the server refuses shows the answer as it is and falls back to the default order', async ({ page }) => {
  const asked = await recordWhatIsAsked(page);
  await page.route(/\/gui\/api\/v1\/usertask$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { sort } = route.request().postDataJSON() as Sorted;
    if (!sort) return route.fallback();
    return route.fulfill({ status: 400, contentType: 'text/plain', body: 'Cannot sort by "title.en"' });
  });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await sortOn(page, 'title', 'Title');
  await expect(page.locator('.v-snackbar').last()).toHaveText('Cannot sort by "title.en"');
  await expect.poll(() => lastSort(asked)).toEqual({ sort: undefined, sortAscending: undefined });
  await expect(headerOf(page, 'title')).not.toHaveAttribute('aria-sort', /ascending|descending/);
  await expect(rowsOf(page)).toHaveCount(1);
});
