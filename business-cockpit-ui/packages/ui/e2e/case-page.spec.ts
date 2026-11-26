import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, clara, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const loanCase = (id: string, extra: object = {}) => ({
  id,
  createdAt: '2026-01-01T08:00:00Z',
  updatedAt: '2026-01-01T08:00:00Z',
  workflowModuleId: 'vue-module',
  bpmnProcessId: 'LoanApproval',
  businessId: `B-${id}`,
  title: { en: `Loan ${id}` },
  details: { applicant: 'Ada' },
  workflowModuleUri: '/wm/vue-module',
  ...extra,
});

// The server of a test holds the cases; the notes written to it are collected.
const answerCases = async (page: Page, cases: { id: string }[], tasks: object[] = []) => {
  const { changes } = await answerTheCockpit(page, tasks);
  const { asked } = await serveTheModules(page, ['vue-module']);
  const reads: string[] = [];
  await page.route(/\/gui\/api\/v1\/workflow\/([^/?]+)(\?.*)?$/, (route) => {
    const found = cases.find(({ id }) => id === new URL(route.request().url()).pathname.split('/').at(-1));
    if (route.request().method() !== 'GET') return route.fallback();
    reads.push(route.request().url());
    return found ? route.fulfill({ json: found }) : route.fulfill({ status: 404, json: {} });
  });
  await page.route(/\/workflow\/([^/]+)\/note$/, (route) => {
    changes.push({ method: route.request().method(), path: new URL(route.request().url()).pathname.replace('/gui/api/v1', ''), query: {}, body: route.request().postDataJSON() });
    return route.fulfill({ status: 200, json: {} });
  });
  return { changes, asked, reads };
};

const header = (page: Page) => page.locator('.v-toolbar');
const area = (page: Page, name: string) => page.locator(`[data-area="${name}"]`);

test('WP-001 opening a case loads it and shows the web components the module names, and the entries load only now', async ({ page }) => {
  const { asked, reads } = await answerCases(page, [loanCase('w1')]);
  await page.goto('/workflows');
  expect(asked.filter((path) => path.includes('LoanPage'))).toEqual([]);

  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  expect(reads).toHaveLength(1);
  expect(asked.filter((path) => path.includes('LoanPage'))).not.toEqual([]);
});

test('WP-001 a case the module draws nothing for shows the page without web components, and an unknown case a note', async ({ page }) => {
  await answerCases(page, [loanCase('other', { bpmnProcessId: 'Other' })]);
  await page.goto('/workflows/other');
  await expect(page.getByTestId('no-form')).toBeVisible();
  await page.goto('/workflows/missing');
  await expect(page.getByTestId('part-retry')).toBeVisible();
});

test('WP-008 the areas of the interview are shown, each with the properties of a case area, and sendTo reaches the named area', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  await page.goto('/workflows/w1');
  await expect(area(page, 'information').getByText('Applicant: Ada')).toBeVisible();
  await expect(area(page, 'body').getByText('Loan of Ada')).toBeVisible();
  await expect(area(page, 'actions').getByText('No action')).toBeVisible();

  const answers = await page.evaluate(() => new Promise<unknown[]>((resolve) => {
    const from = document.querySelector('[data-area="body"] > *')!;
    const answers: unknown[] = [];
    from.addEventListener('bc-response', (event) => answers.push((event as CustomEvent).detail));
    from.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action: 'page.sendTo', args: { target: 'information', message: 'hi' } } }));
    setTimeout(() => resolve(answers), 300);
  }));
  expect(answers).toEqual([{ requestId: 'r1', ok: true }]);
});

test('WP-003 the case page answers getUserTasks with the user tasks of the case', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  await page.route('**/gui/api/v1/workflow/w1/usertasks*', (route) => route.fulfill({ json: [{ id: 't1' }] }));
  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();

  const answers = await page.evaluate(() => new Promise<unknown[]>((resolve) => {
    const from = document.querySelector('[data-area="information"] > *')!;
    const answers: unknown[] = [];
    from.addEventListener('bc-response', (event) => answers.push((event as CustomEvent).detail));
    from.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action: 'workflow.getUserTasks', args: { workflowId: 'w1', activeOnly: false } } }));
    setTimeout(() => resolve(answers), 300);
  }));
  expect(answers).toEqual([{ requestId: 'r1', ok: true, result: [{ id: 't1' }] }]);
});

test('WP-007 the case page has no header, footer or back button of its own; the header shows the note of the case and no task action', async ({ page }) => {
  const { changes } = await answerCases(page, [loanCase('w1', { note: 'Call back' })]);
  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  await expect(page.locator('main header, main footer')).toHaveCount(0);
  await expect(page.getByTestId('back-to-list')).toHaveCount(0);
  await expect(header(page).getByTestId('task-header-actions')).toHaveCount(0);
  for (const name of ['Claim', 'Propose', 'Follow-up', 'Mark as unread']) await expect(header(page).getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(header(page)).not.toContainText('Loan w1');
  await expect(header(page)).not.toContainText('B-w1');

  const note = header(page).getByRole('textbox', { name: 'Note' });
  await expect(note).toHaveValue('Call back');
  await note.fill('Done');
  await note.press('Enter');
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0]).toMatchObject({ path: '/workflow/w1/note', body: { text: 'Done' } });
});

test('TF-013 the link from a task to its case opens the case page of the cockpit', async ({ page }) => {
  const clicked = task('t1', { workflowId: 'w1', workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'review', assignee: clara, workflowModuleUri: '/wm/vue-module' });
  await answerCases(page, [loanCase('w1')], [clicked]);
  await page.route(/\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, (route) => route.fulfill({ json: clicked }));
  await page.goto('/tasks/t1');
  await expect(page.getByText('Area: body')).toBeVisible();

  // The module asks for the way to the case of its task; the cockpit answers with its own case page.
  await page.evaluate(() => {
    const from = document.querySelector('[data-area="body"] > *')!;
    from.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: 'r1', action: 'userTask.navigateToWorkflow', args: { userTaskId: 't1' } } }));
  });
  await expect(page).toHaveURL(/\/workflows\/w1$/);
  await expect(page.getByText('Loan of Ada')).toBeVisible();
});

test('NAV-004 a case page opened by its address in a new browser shows the case', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await answerCases(page, [loanCase('w1')]);
  await page.goto('/workflows/w1');
  await expect(page).toHaveURL(/\/workflows\/w1$/);
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  await context.close();
});
