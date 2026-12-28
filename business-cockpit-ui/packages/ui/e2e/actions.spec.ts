import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, carl, clara, rowOfTask, rowsOf, task, toolbarOf, hoverAndClick, waitForTheLastColumn } from './cockpitAnswers';

const isBold = (row: ReturnType<typeof rowsOf>) => row.evaluate((element) => Number(getComputedStyle(element).fontWeight) >= 600);

test('ACT-001 claim makes the user the assignee and the row shows it', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Claim', exact: true }).click();

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/claim', body: { userTaskIds: ['t1'] } }),
  ]);
  await expect(rowOfTask(page, 't1').getByTestId('assignee-name')).toHaveText('C. Clerk');
  await expect(rowOfTask(page, 't1').getByTestId('claimed-bar')).toBeVisible();
  await expect(rowOfTask(page, 't2').getByTestId('assignee-name')).toHaveCount(0);
});

test('ACT-003 unclaim removes the user as assignee and the row shows it', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('mine', { assignee: clara })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  const cell = rowsOf(page).first().locator('[data-column="assignee"]');
  await hoverAndClick(cell, cell.getByRole('checkbox'));

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/mine/claim', query: { unclaim: 'true' } }),
  ]);
  await expect(cell.getByTestId('assignee-name')).toHaveCount(0);
  await expect(rowsOf(page).first().getByTestId('claimed-bar')).toHaveCount(0);
});

test('ACT-004 propose to a person found by search makes the person a candidate user', async ({ page }) => {
  const { changes, searched } = await answerTheCockpit(page, [task('t1')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);
  await rowOfTask(page, 't1').getByRole('checkbox').first().check();

  await toolbarOf(page).getByRole('button', { name: 'Propose', exact: true }).click();
  await page.getByTestId('propose-details').getByRole('textbox').fill('berta');
  await expect.poll(() => searched).toContain('berta');
  await page.getByTestId('propose-details').getByText('Berta Boss').click();

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/assign', query: { userId: 'berta.boss' }, body: { userTaskIds: ['t1'] } }),
  ]);
  await expect(rowOfTask(page, 't1').getByTestId('candidates-one')).toBeVisible();
});

test('ACT-005 removing a candidate user takes the person off the task', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1', { candidateUsers: [berta] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(1);

  await hoverAndClick(rowsOf(page).first().getByTestId('candidates-one'), page.getByTestId('candidate-list').getByRole('button', { name: 'Remove B. Boss' }));

  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/assign', query: { unassign: 'true', userId: 'berta.boss' } }),
  ]);
  await expect(rowsOf(page).first().getByTestId('candidates-one')).toHaveCount(0);
  await expect(rowsOf(page).first().getByTestId('candidates-several')).toHaveCount(0);
});

// Resolves once nothing in the list moves any more: no request is open and the place kept its position for 30 frames.
const waitUntilSettled = async (place: Locator, openRequests: Set<unknown>) => {
  await expect.poll(async () => {
    const stayed = await place.evaluate(async (element) => {
      const position = () => JSON.stringify(element.getBoundingClientRect());
      const before = position();
      for (let frame = 0; frame < 30; frame++) {
        await new Promise(requestAnimationFrame);
        if (!element.isConnected || position() !== before) return false;
      }
      return true;
    });
    return stayed && openRequests.size === 0;
  }).toBe(true);
};
const moveTheMouseOnceOnto = async (page: Page, place: Locator) => {
  const box = (await place.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
};

// The other tests move the mouse again when nothing opens. This one must not: a user moves it once.
test('ACT-005 the candidates and the box to claim show when the mouse comes to them for the first time', async ({ page }) => {
  const openRequests = new Set<unknown>();
  page.on('request', (request) => {
    // the stream of the updates stays open as long as the page
    if (!request.url().endsWith('/gui/api/v1/updates')) openRequests.add(request);
  });
  page.on('requestfinished', (request) => openRequests.delete(request));
  page.on('requestfailed', (request) => openRequests.delete(request));
  await answerTheCockpit(page, [task('t1'), task('t2', { candidateUsers: [berta] })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  const candidates = rowOfTask(page, 't2').getByTestId('candidates-one');
  await waitForTheLastColumn(page);
  await waitUntilSettled(candidates, openRequests);
  await expect(page.getByTestId('candidate-list')).toHaveCount(0);
  await moveTheMouseOnceOnto(page, candidates);
  await expect(page.getByTestId('candidate-list')).toBeVisible();

  const assignee = rowOfTask(page, 't1').locator('[data-column="assignee"]');
  await expect(assignee.getByRole('checkbox')).toBeHidden();
  await moveTheMouseOnceOnto(page, assignee);
  await expect(assignee.getByRole('checkbox')).toBeVisible();
});

test('ACT-006 mark as read and mark as unread change the bold state of the row', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1'), task('t2', { read: '2026-01-01T09:00:00Z' })]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);
  expect(await isBold(rowOfTask(page, 't1'))).toBe(true);
  expect(await isBold(rowOfTask(page, 't2'))).toBe(false);

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect.poll(() => isBold(rowOfTask(page, 't1'))).toBe(false);

  await toolbarOf(page).getByRole('button', { name: 'Mark as unread', exact: true }).click();
  await expect.poll(() => isBold(rowOfTask(page, 't1'))).toBe(true);
  expect(changes).toEqual([
    expect.objectContaining({ path: '/usertask/mark-as-read', query: { unread: 'false' } }),
    expect.objectContaining({ path: '/usertask/mark-as-read', query: { unread: 'true' } }),
  ]);
});

const farAway = '2099-05-04';
// The task comes back at the start of its day, in the time zone of the browser.
const startOfDay = new Date(`${farAway}T00:00:00`).toISOString();

test('ACT-007 a follow-up date is set and deleted for one task and for the selected tasks', async ({ page }) => {
  const { changes } = await answerTheCockpit(page, [task('t1'), task('t2'), task('t3')]);
  await page.goto('/tasks');
  await page.getByRole('button', { name: /All open/ }).click();
  await expect(rowsOf(page)).toHaveCount(3);

  // one task: in the follow-up cell of its row
  await rowOfTask(page, 't1').locator('[data-column="followUpDate"]').click();
  const details = page.getByTestId('follow-up-details').and(page.locator(':visible'));
  await details.getByLabel('Date').fill(farAway);
  await details.getByRole('button', { name: 'Set', exact: true }).click();
  await expect.poll(() => changes).toEqual([
    expect.objectContaining({ method: 'PATCH', path: '/usertask/t1/follow-up-date', body: { timestamp: startOfDay } }),
  ]);
  await expect(rowOfTask(page, 't1').locator('[data-column="followUpDate"]')).not.toBeEmpty();
  await expect(details).toBeHidden();

  // the selected tasks: with the tool of the toolbar
  await rowOfTask(page, 't2').getByRole('checkbox').first().check();
  await rowOfTask(page, 't3').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Follow-up', exact: true }).click();
  await details.getByLabel('Date').fill(farAway);
  await details.getByRole('button', { name: 'Set', exact: true }).click();
  await expect.poll(() => changes.length).toBe(3);
  expect(changes.slice(1).map((change) => change.path).sort()).toEqual(['/usertask/t2/follow-up-date', '/usertask/t3/follow-up-date']);
  await expect(rowOfTask(page, 't3').locator('[data-column="followUpDate"]')).not.toBeEmpty();
  await expect(details).toBeHidden();

  // deleting clears the date of the selected tasks, and of one task
  await toolbarOf(page).getByRole('button', { name: 'Follow-up', exact: true }).click();
  await details.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => changes.length).toBe(5);
  expect(changes.slice(3)).toEqual([
    expect.objectContaining({ path: expect.stringMatching(/\/usertask\/t[23]\/follow-up-date/), body: {} }),
    expect.objectContaining({ path: expect.stringMatching(/\/usertask\/t[23]\/follow-up-date/), body: {} }),
  ]);
  await expect(rowOfTask(page, 't3').locator('[data-column="followUpDate"]')).toBeEmpty();
  await expect(details).toBeHidden();

  await rowOfTask(page, 't1').locator('[data-column="followUpDate"]').click();
  await details.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => changes.length).toBe(6);
  await expect(rowOfTask(page, 't1').locator('[data-column="followUpDate"]')).toBeEmpty();
});

test('TL-021 a task put on follow-up leaves the open tasks until its date has come and stays in all open', async ({ page }) => {
  await answerTheCockpit(page, [task('t1'), task('t2')]);
  await page.goto('/tasks');
  await expect(rowsOf(page)).toHaveCount(2);

  await rowOfTask(page, 't1').getByRole('checkbox').first().check();
  await toolbarOf(page).getByRole('button', { name: 'Follow-up', exact: true }).click();
  const details = page.getByTestId('follow-up-details').and(page.locator(':visible'));
  await details.getByLabel('Date').fill(farAway);
  await details.getByRole('button', { name: 'Set', exact: true }).click();

  // the row leaves the list at once, and is still away after the list is read again
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowOfTask(page, 't1')).toHaveCount(0);
  await page.reload();
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowOfTask(page, 't2')).toHaveCount(1);

  await page.getByRole('button', { name: /All open/ }).click();
  await expect(rowsOf(page)).toHaveCount(2);
  await expect(rowOfTask(page, 't1').locator('[data-column="followUpDate"]')).not.toBeEmpty();
});
