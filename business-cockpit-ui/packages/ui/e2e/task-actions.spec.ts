import { expect, test } from './fixtures';
import { answerTheCockpit, berta, carl, clara, rowOfTask, rowsOf, task, toolbarOf, hoverAndClick, hoverUntil, waitForTheLastColumn } from './cockpitAnswers';

test('TL-029 the tools stand in a toolbar above the rows, always shown, those on the selection disabled without one', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const toolbar = toolbarOf(page);
  await expect(toolbar).toBeVisible();
  const toolbarBox = (await toolbar.boundingBox())!;
  const rowBox = (await rowsOf(page).first().boundingBox())!;
  expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(rowBox.y + 1);

  const tools = ['Claim', 'Propose', 'Mark as read', 'Mark as unread', 'Note'];
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeDisabled();
  }
  await rowOfTask(page, 't1').getByRole('checkbox').check();
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool, exact: true })).toBeEnabled();
  }
});

test('TL-011 the id column is a checkbox which selects the row and the id is not shown', async ({ page }) => {
  await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const cell = rowOfTask(page, 't1').locator('[data-column="id"]');
  await expect(cell).not.toContainText('t1');
  await cell.getByRole('checkbox').check();
  await expect(rowOfTask(page, 't1').getByRole('checkbox').first()).toBeChecked();
  await expect(rowOfTask(page, 't2').locator('[data-column="id"]').getByRole('checkbox')).not.toBeChecked();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeEnabled();
  await cell.getByRole('checkbox').uncheck();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim', exact: true })).toBeDisabled();
});

test('TL-014 on mouse-over of the assignee cell a checkbox appears which claims the task or gives it back', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('free'), task('mine', { assignee: clara })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const free = rowOfTask(page, 'free').locator('[data-column="assignee"]');
  const claim = free.getByRole('checkbox');
  await expect(claim).toBeHidden();
  await hoverUntil(free, claim);
  await expect(claim).toBeVisible();
  // The box is checked when the server has accepted the claim, not at the click.
  await hoverAndClick(free, claim);
  await expect(claim).toBeChecked();
  await expect.poll(() => changes).toEqual([expect.objectContaining({ method: 'PATCH', path: '/usertask/free/claim', query: {} })]);
  await expect(free.getByTestId('assignee-name')).toHaveText('C. Clerk');

  const mine = rowOfTask(page, 'mine').locator('[data-column="assignee"]');
  await hoverUntil(mine, mine.getByRole('checkbox'));
  await expect(mine.getByRole('checkbox')).toBeChecked();
  await hoverAndClick(mine, mine.getByRole('checkbox'));
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toMatchObject({ path: '/usertask/mine/claim', query: { unclaim: 'true' } });
  await expect(mine.getByTestId('assignee-name')).toHaveCount(0);
});

test('TL-017 on mouse-over the candidate users column lists all persons, each with a bin icon that removes the person', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1', { candidateUsers: [berta, carl] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const list = page.getByTestId('candidate-list');
  // A busy machine can close the hover list while the click still waits for it to hold still; then the mouse goes over the icon again.
  await expect(async () => {
    await hoverUntil(rowsOf(page).first().getByTestId('candidates-several'), list);
    await expect(list).toContainText('B. Boss');
    await expect(list).toContainText('C. Cook');
    await list.getByRole('button', { name: 'Remove C. Cook' }).click({ timeout: 3000 });
  }).toPass();

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/assign', query: { unassign: 'true', userId: 'carl.cook' } }),
  ]);
  await expect(rowsOf(page).first().getByTestId('candidates-one')).toBeVisible();
});

test('TL-030 the details of propose lie over the list and do not move it', async ({ page }) => {
  const { changes, searched } = await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  await rowOfTask(page, 't1').getByRole('checkbox').first().check();

  await waitForTheLastColumn(page);
  const before = (await rowsOf(page).first().boundingBox())!;
  await toolbarOf(page).getByRole('button', { name: 'Propose', exact: true }).click();
  const details = page.getByTestId('propose-details');
  await expect(details).toBeVisible();
  await details.getByRole('textbox').fill('car');
  await expect.poll(() => searched).toContain('car');
  const after = (await rowsOf(page).first().boundingBox())!;
  expect(after).toEqual(before);
  expect(await details.evaluate((element) => getComputedStyle(element.closest('.v-overlay__content')!).position)).toBe('absolute');

  await details.getByText('Carl Cook').click();
  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/assign', query: { userId: 'carl.cook' }, body: { userTaskIds: ['t1'] } }),
  ]);
  await expect(details).toBeHidden();
  await expect(rowOfTask(page, 't1').getByTestId('candidates-one')).toBeVisible();
});

test('TL-025 a note is written per row and for all selected tasks at once', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1'), task('t2', { note: 'old' })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const cell = rowOfTask(page, 't1').locator('[data-column="note"]');
  await cell.click();
  await cell.getByRole('textbox').fill('call back');
  await cell.getByRole('textbox').press('Enter');
  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/note', body: { text: 'call back' } }),
  ]);
  await expect(cell).toHaveText('call back');

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await rowOfTask(page, 't2').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Note', exact: true }).click();
  const details = page.getByTestId('note-details');
  await details.getByRole('textbox').fill('all done');
  await details.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toMatchObject({ method: 'PATCH', path: '/usertask/note', body: { userTaskIds: ['t1', 't2'], text: 'all done' } });
  await expect(rowOfTask(page, 't2').locator('[data-column="note"]')).toHaveText('all done');
});
