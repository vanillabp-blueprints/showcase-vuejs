import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, clara, rowOfTask, rowsOf, task, toolbarOf, hoverAndClick, hoverUntil } from './cockpitAnswers';

// The cockpit refuses every change of tasks with one status; later routes win over the shared answers.
const refuseChanges = (page: Page, status: number) =>
  page.route('**/gui/api/v1/usertask/**', (route) =>
    route.request().method() === 'PATCH' ? route.fulfill({ status, json: {} }) : route.fallback());

const answerReadOf = (page: Page, id: string, current: object, reads: string[]) =>
  page.route(`**/gui/api/v1/usertask/${id}`, (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    reads.push(id);
    return route.fulfill({ json: current });
  });

const notice = (page: Page) => page.locator('.v-snackbar').last();

test('ACT-008 the effect of an action shows when the server has accepted it, not before', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')]);
  let accept: () => void = () => undefined;
  const accepted = new Promise<void>((resolve) => { accept = resolve; });
  await page.route('**/gui/api/v1/usertask/claim', async (route) => {
    await accepted;
    await route.fulfill({ status: 200, json: {} });
  });
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Claim', exact: true }).click();
  await page.waitForTimeout(300);
  await expect(rowOfTask(page, 't1').getByTestId('assignee-name')).toHaveCount(0);

  accept();
  await expect(rowOfTask(page, 't1').getByTestId('assignee-name')).toHaveText('C. Clerk');
});

test('ACT-009 the tools which change a task are disabled for an ended task, mark as read stays', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('over', { endedAt: '2026-01-02T08:00:00Z', candidateUsers: [berta] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const row = rowOfTask(page, 'over');

  const cell = row.locator('[data-column="assignee"]');
  await hoverUntil(cell, cell.getByRole('checkbox'));
  await expect(cell.getByRole('checkbox')).toBeDisabled();
  await hoverUntil(row.getByTestId('candidates-one'), page.getByTestId('candidate-list'));
  await expect(page.getByTestId('candidate-list').getByRole('button', { name: 'Remove B. Boss' })).toBeDisabled();
  await row.locator('[data-column="note"]').click();
  await expect(row.getByTestId('note-input')).toHaveCount(0);

  await row.getByRole('checkbox').first().check();
  const toolbar = toolbarOf(page);
  for (const tool of ['Claim', 'Propose', 'Follow-up', 'Note']) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeDisabled();
  }
  await expect(toolbar.getByRole('button', { name: 'Mark as read', exact: true })).toBeEnabled();
  await expect(toolbar.getByRole('button', { name: 'Mark as unread', exact: true })).toBeEnabled();
  await toolbar.getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ path: '/usertask/mark-as-read' })]);
});

test('ACT-010 a failed action says only that it failed, the same for a task which does not exist', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const claimBox = rowOfTask(page, 't1').locator('[data-column="assignee"]');

  const texts: string[] = [];
  for (const status of [404, 403, 500]) {
    await page.unroute('**/gui/api/v1/usertask/**');
    await refuseChanges(page, status);
    await hoverAndClick(claimBox, claimBox.getByRole('checkbox'));
    await expect(notice(page)).toContainText('The action failed.');
    texts.push(await notice(page).innerText());
    await expect(claimBox.getByTestId('assignee-name')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.mouse.move(0, 0);
  }
  expect(new Set(texts).size).toBe(1);
  expect(texts[0]).not.toMatch(/not found|exist|404|403|permission/i);
  expect(changes).toEqual([]);
});

test('ACT-012 claiming a task another user holds asks first, every time, with no way to switch the question off', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('theirs', { assignee: berta }), task('free')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  const cell = rowOfTask(page, 'theirs').locator('[data-column="assignee"]');
  const question = page.getByRole('dialog');

  await hoverAndClick(cell, cell.getByRole('checkbox'));
  await expect(question).toContainText('Another user holds the task');
  await expect(question.getByRole('checkbox')).toHaveCount(0);
  await expect(question).not.toContainText(/ask again|remember/i);
  await question.getByRole('button', { name: 'No' }).click();
  await expect(question).toBeHidden();
  expect(changes).toEqual([]);
  await expect(cell.getByTestId('assignee-name')).toHaveText('B. Boss');

  await hoverAndClick(cell, cell.getByRole('checkbox'));
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Yes' }).click();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ path: '/usertask/theirs/claim' })]);
  await expect(cell.getByTestId('assignee-name')).toHaveText('C. Clerk');
});

test('ACT-012 the claim of the toolbar asks when a selected task has another assignee', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('theirs', { assignee: berta }), task('free')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  await rowOfTask(page, 'theirs').getByRole('checkbox').first().check();
  await rowOfTask(page, 'free').getByRole('checkbox').first().check();

  await toolbarOf(page).getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Another user holds the task');
  expect(changes).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Yes' }).click();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ path: '/usertask/claim', body: { userTaskIds: ['theirs', 'free'] } })]);
});

test('ACT-013 a 409 reads the task again, redraws the row and says whether the task ended or was suspended', async ({ page }) => {
  await answerTheCockpit(page, [task('a'), task('b')]);
  const reads: string[] = [];
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  await refuseChanges(page, 409);
  await answerReadOf(page, 'a', task('a', { endedAt: '2026-01-02T08:00:00Z', endReason: 'COMPLETED' }), reads);
  await answerReadOf(page, 'b', task('b', { suspendedAt: '2026-01-02T08:00:00Z' }), reads);

  const boxOfA = rowOfTask(page, 'a').locator('[data-column="assignee"]');
  await hoverAndClick(boxOfA, boxOfA.getByRole('checkbox'));
  await expect.poll(() => reads).toEqual(['a']);
  await expect(notice(page)).toContainText('The task has ended.');
  await expect(rowOfTask(page, 'a')).toHaveClass(/state-completed/);
  await expect(rowOfTask(page, 'a').getByTestId('assignee-name')).toHaveCount(0);
  await expect(boxOfA.getByRole('checkbox')).toBeDisabled();

  const boxOfB = rowOfTask(page, 'b').locator('[data-column="assignee"]');
  await hoverAndClick(boxOfB, boxOfB.getByRole('checkbox'));
  await expect.poll(() => reads).toEqual(['a', 'b']);
  await expect(notice(page)).toContainText('The task was suspended.');
  await expect(rowOfTask(page, 'b')).toHaveClass(/state-suspended/);
});

test('ACT-015 a 400 of unclaim reads the task again, redraws the row and says another user holds the task', async ({ page }) => {
  await answerTheCockpit(page, [task('t1', { assignee: clara })]);
  const reads: string[] = [];
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await refuseChanges(page, 400);
  await answerReadOf(page, 't1', task('t1', { assignee: berta }), reads);

  const cell = rowsOf(page).first().locator('[data-column="assignee"]');
  await hoverAndClick(cell, cell.getByRole('checkbox'));

  await expect.poll(() => reads).toEqual(['t1']);
  await expect(notice(page)).toContainText('Another user holds the task.');
  await expect(cell.getByTestId('assignee-name')).toHaveText('B. Boss');
  await expect(rowsOf(page).first().getByTestId('claimed-bar')).toHaveCount(0);
});
