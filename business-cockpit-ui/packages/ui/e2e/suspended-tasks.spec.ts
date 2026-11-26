import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, berta, rowOfTask, rowsOf, task, toolbarOf } from './cockpitAnswers';

const suspendedAt = '2026-01-02T08:00:00Z';

// The update stream of a test stays silent until the test releases one delivery.
const answerTheStream = async (page: Page) => {
  let release: (events: string) => void = () => undefined;
  const opened = new Promise<string>((resolve) => { release = resolve; });
  let connections = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    connections += 1;
    if (connections > 1) return;
    await route.fulfill({ contentType: 'text/event-stream', body: await opened });
  });
  return (id: string) => release(`event: UserTask\ndata: ${JSON.stringify([{ event: { id, name: 'UserTask', type: 'UPDATE' }, source: 'UserTask', timestamp: 1, workflowModuleId: 'm' }])}\n\n`);
};

test('ACT-016 a suspended task takes no claim, unclaim, propose or remove candidate; follow-up, note and mark as read stay', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('paused', { suspendedAt, candidateUsers: [berta] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const row = rowOfTask(page, 'paused');

  const cell = row.locator('[data-column="assignee"]');
  await cell.hover();
  await expect(cell.getByRole('checkbox')).toBeDisabled();
  await row.getByTestId('candidates-one').hover();
  await expect(page.getByTestId('candidate-list').getByRole('button', { name: 'Remove B. Boss' })).toBeDisabled();
  await row.locator('[data-column="note"]').click();
  await expect(row.getByTestId('note-input')).toBeVisible();
  await page.keyboard.press('Escape');

  await row.getByRole('checkbox').first().check();
  const toolbar = toolbarOf(page);
  for (const tool of ['Claim', 'Propose']) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeDisabled();
  }
  for (const tool of ['Follow-up', 'Note', 'Mark as read', 'Mark as unread']) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeEnabled();
  }
  expect(changes).toEqual([]);
});

test('ACT-017 a suspended task activated again takes actions again, without a reload', async ({ page }) => {
  const tasks = [task('paused', { suspendedAt })];
  await answerTheCockpit(page, tasks);
  const deliver = await answerTheStream(page);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  const cell = rowOfTask(page, 'paused').locator('[data-column="assignee"]');
  await cell.hover();
  await expect(cell.getByRole('checkbox')).toBeDisabled();

  await page.route('**/gui/api/v1/usertask/paused', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: task('paused') }) : route.fallback());
  deliver('paused');

  await expect(rowOfTask(page, 'paused')).toHaveClass(/state-active/);
  await cell.hover();
  await expect(cell.getByRole('checkbox')).toBeEnabled();
  await rowOfTask(page, 'paused').getByRole('checkbox').first().check();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeEnabled();
});
