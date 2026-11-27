import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, rowOfTask, rowsOf, task, toolbarOf } from './cockpitAnswers';

const ended = { endedAt: '2026-01-02T08:00:00Z' };
const suspended = { suspendedAt: '2026-01-02T08:00:00Z' };
const farAway = '2099-01-01';

const select = async (page: Page, ...ids: string[]) => {
  await expect(rowsOf(page)).not.toHaveCount(0);
  for (const id of ids) await rowOfTask(page, id).getByRole('checkbox').first().check();
};
const tool = (page: Page, name: string) => toolbarOf(page).getByRole('button', { name, exact: true });
const question = (page: Page) => page.getByRole('dialog');
const proposeTo = async (page: Page) => {
  await tool(page, 'Propose').click();
  await page.getByTestId('propose-details').getByRole('textbox').fill('berta');
  await page.getByTestId('propose-details').getByText('Berta Boss').click();
};

test('TL-019 the selected tasks are claimed, proposed, marked as read and noted together', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('a'), task('b'), task('c')]);
  await page.goto('/tasks');
  await select(page, 'a', 'b', 'c');

  await tool(page, 'Claim').click();
  await proposeTo(page);
  await tool(page, 'Mark as read').click();
  await tool(page, 'Note').click();
  await page.getByTestId('note-details').getByRole('textbox').fill('all');
  await page.getByTestId('note-details').getByRole('button', { name: 'Save' }).click();

  const ids = ['a', 'b', 'c'];
  await expect.poll(() => changes.map((change) => change.path)).toEqual(['/usertask/claim', '/usertask/assign', '/usertask/mark-as-read', '/usertask/note']);
  expect(changes.map((change) => (change.body as { userTaskIds: string[] }).userTaskIds)).toEqual([ids, ids, ids, ids]);
});

test('TL-031 switching to another list drops the selection', async ({ page }) => {
  await answerTheCockpit(page, [task('a'), task('b')]);
  // My tasks shows the same rows, so only the dropped selection can disable the tools.
  await page.route('**/gui/api/v1/current-user/usertask', (route) =>
    route.fulfill({ json: { serverTimestamp: '2026-01-01T00:00:00Z', page: { number: 0, size: 20, totalElements: 2, totalPages: 1 }, userTasks: [task('a'), task('b')] } }));
  await page.goto('/tasks');
  await select(page, 'a', 'b');
  await expect(tool(page, 'Claim')).toBeEnabled();

  await page.getByRole('banner').getByRole('link', { name: /^My tasks/ }).click();
  await expect(page).toHaveURL(/my-tasks/);
  await expect(rowsOf(page)).toHaveCount(2);
  await expect(tool(page, 'Claim')).toBeDisabled();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
});

test('ACT-018 claim and propose ask before they leave out ended and suspended tasks', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('ok'), task('over', ended), task('paused', suspended)]);
  await page.goto('/tasks');
  await page.getByRole('button', { name: /All open/ }).click();
  await select(page, 'ok', 'over', 'paused');

  await tool(page, 'Claim').click();
  await expect(question(page)).toContainText('ended or suspended tasks');
  await question(page).getByRole('button', { name: 'No' }).click();
  expect(changes).toEqual([]);

  await tool(page, 'Claim').click();
  await question(page).getByRole('button', { name: 'Yes' }).click();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ path: '/usertask/claim', body: { userTaskIds: ['ok'] } })]);

  await proposeTo(page);
  await expect(question(page)).toContainText('ended or suspended tasks');
  await question(page).getByRole('button', { name: 'Yes' }).click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toMatchObject({ path: '/usertask/assign', body: { userTaskIds: ['ok'] } });
});

test('ACT-018 follow-up and note leave out ended tasks without a question, read and unread send for all', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('ok'), task('over', ended), task('paused', suspended)]);
  await page.goto('/tasks');
  await page.getByRole('button', { name: /All open/ }).click();
  await select(page, 'ok', 'over', 'paused');

  await tool(page, 'Note').click();
  await page.getByTestId('note-details').getByRole('textbox').fill('hello');
  await page.getByTestId('note-details').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ path: '/usertask/note', body: { userTaskIds: ['ok', 'paused'], text: 'hello' } })]);

  await tool(page, 'Follow-up').click();
  const details = page.getByTestId('follow-up-details').and(page.locator(':visible'));
  await details.getByLabel('Date').fill(farAway);
  await details.getByRole('button', { name: 'Set', exact: true }).click();
  await expect.poll(() => changes.length).toBe(3);
  expect(changes.slice(1).map((change) => change.path).sort()).toEqual(['/usertask/ok/follow-up-date', '/usertask/paused/follow-up-date']);

  await tool(page, 'Mark as unread').click();
  await expect.poll(() => changes.length).toBe(4);
  expect(changes[3]).toMatchObject({ path: '/usertask/mark-as-read', body: { userTaskIds: ['ok', 'over', 'paused'] } });
  await expect(question(page)).toHaveCount(0);
});
