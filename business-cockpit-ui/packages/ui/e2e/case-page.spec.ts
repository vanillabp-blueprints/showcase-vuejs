import { expect, test, type Page } from '@playwright/test';
import { answerTheCockpit, clara, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';
import { names } from '../../../e2e/modules/vue-module/src/names.js';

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

const caseRequest = /\/gui\/api\/v1\/workflow\/w1(\?.*)?$/;
const dataEntry = '**/wm/vue-module/entries/WorkflowPage-*.js*';
const pageEntry = '**/wm/vue-module/entries/LoanPage-*.js*';
const loadingSign = (page: Page) => page.getByTestId('loading-sign');
const partNote = (page: Page) => page.getByTestId('part-note');

const slowly = (page: Page, pattern: string | RegExp, milliseconds: number) =>
  page.route(pattern, async (route) => {
    await new Promise((done) => setTimeout(done, milliseconds));
    await route.fallback();
  });

const failOnce = async (page: Page, pattern: string | RegExp) => {
  let failed = false;
  await page.route(pattern, (route) => (failed ? route.fallback() : ((failed = true), route.abort())));
};

test('WP-009 the note of an open case is an input field in the header at once, behind no button', async ({ page }) => {
  await answerCases(page, [loanCase('w1', { note: 'Call back' })]);
  await page.goto('/workflows/w1');
  await expect(header(page).getByRole('textbox', { name: 'Note' })).toBeVisible();
  await expect(header(page).getByRole('textbox', { name: 'Note' })).toHaveValue('Call back');
  await expect(header(page).getByRole('button', { name: 'Note' })).toHaveCount(0);
});

test('WP-010 opening a case shows a loading state of its own while the case loads, while the data entry loads and while the visual entry loads', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  for (const slow of [caseRequest, dataEntry, pageEntry]) await slowly(page, slow, 900);
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { stepsSeen: seen });
    new MutationObserver(() => {
      const step = document.querySelector('[data-testid="loading-sign"]')?.getAttribute('data-step');
      if (step && seen.at(-1) !== step) seen.push(step);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  await expect(loadingSign(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { stepsSeen: string[] }).stepsSeen)).toEqual(['workflow', 'ask', 'draw']);
});

test('WP-010 a case which does not load, a data entry and a visual entry which fail show a note with a retry button, and the retry shows the page', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  await failOnce(page, caseRequest);
  await page.goto('/workflows/w1');
  await expect(partNote(page)).toContainText('The case could not be loaded');
  await page.getByTestId('part-retry').click();
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  await expect(partNote(page)).toHaveCount(0);

  for (const pattern of [dataEntry, pageEntry]) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const fresh = await page.context().newPage();
    await answerCases(fresh, [loanCase('w1')]);
    await failOnce(fresh, pattern);
    await fresh.goto('/workflows/w1');
    await expect(partNote(fresh)).toContainText('vue-module');
    await fresh.getByTestId('part-retry').click();
    await expect(fresh.getByText('Loan of Ada')).toBeVisible();
    await expect(partNote(fresh)).toHaveCount(0);
    await fresh.close();
  }
});

test('WP-011 the header of an open case shows neither the title nor the business id', async ({ page }) => {
  await answerCases(page, [loanCase('w1', { title: { en: 'Unmistakable title' }, businessId: 'BIZ-4711' })]);
  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  await expect(header(page)).not.toContainText('Unmistakable title');
  await expect(header(page)).not.toContainText('BIZ-4711');
});

const answerPageWith = (page: Page, elements: Record<string, string>) =>
  page.route(dataEntry, (route) =>
    route.fulfill({ body: `export const workflowPage = () => ({ entry: 'LoanPage', element: ${JSON.stringify(elements)} });`, contentType: 'text/javascript' }));

const loanPartOf = (part: string) => names.workflow('LoanApproval', part);

test('WP-012 the web component of all is drawn when the object names no area of the page, and never together with areas', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  await answerPageWith(page, { all: loanPartOf('page'), somewhere: loanPartOf('actions') });
  await page.goto('/workflows/w1');
  await expect(area(page, 'all').getByText('Loan of Ada')).toBeVisible();
  await expect(page.getByText('No action')).toHaveCount(0);
  await expect(area(page, 'body')).toBeEmpty();
});

test('WP-012 the areas the page knows are drawn and all is not drawn next to them', async ({ page }) => {
  await answerCases(page, [loanCase('w1')]);
  await answerPageWith(page, { all: loanPartOf('actions'), body: loanPartOf('body') });
  await page.goto('/workflows/w1');
  await expect(area(page, 'body').getByText('Loan of Ada')).toBeVisible();
  await expect(area(page, 'all')).toBeEmpty();
  await expect(page.getByText('No action')).toHaveCount(0);
});

// The update stream of a test stays silent until the test delivers an update of one case.
const answerTheStream = async (page: Page) => {
  let release: (events: string) => void = () => undefined;
  const opened = new Promise<string>((resolve) => { release = resolve; });
  let connections = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    connections += 1;
    if (connections > 1) return;
    await route.fulfill({ contentType: 'text/event-stream', body: await opened });
  });
  return (id: string, who: { initiator?: string; initiatorKind?: string }) =>
    release(`event: Workflow\ndata: ${JSON.stringify([{ event: { id, name: 'Workflow', type: 'UPDATE', ...who }, source: 'Workflow', timestamp: 1, workflowModuleId: 'vue-module' }])}\n\n`);
};

test('WP-014 an update of the open case reads it again and gives its web components the new case; a person other than the user gets a toast which stays', async ({ page }) => {
  const cases = [loanCase('w1')];
  const { reads } = await answerCases(page, cases);
  const deliver = await answerTheStream(page);
  await page.goto('/workflows/w1');
  await expect(page.getByText('Loan of Ada')).toBeVisible();
  expect(reads).toHaveLength(1);

  Object.assign(cases[0], { details: { applicant: 'Grace' } });
  deliver('w1', { initiatorKind: 'USER', initiator: 'berta.boss' });
  await expect(page.getByText('Loan of Grace')).toBeVisible();
  expect(reads).toHaveLength(2);
  const toast = page.getByTestId('toast-text-info');
  await expect(toast).toContainText('berta.boss');
  await page.waitForTimeout(6000);
  await expect(toast).toBeVisible();
  await toast.click();
  await expect(toast).toHaveCount(0);
});

for (const [what, who] of [['the user itself', { initiatorKind: 'USER', initiator: 'clara.clerk' }], ['the system', { initiatorKind: 'SYSTEM' }], ['the cockpit', { initiatorKind: 'COCKPIT' }]] as const) {
  test(`WP-014 an update made by ${what} reads the case again and shows no toast`, async ({ page }) => {
    const cases = [loanCase('w1')];
    await answerCases(page, cases);
    const deliver = await answerTheStream(page);
    await page.goto('/workflows/w1');
    await expect(page.getByText('Loan of Ada')).toBeVisible();
    Object.assign(cases[0], { details: { applicant: 'Grace' } });
    deliver('w1', who);
    await expect(page.getByText('Loan of Grace')).toBeVisible();
    await expect(page.getByTestId('toasts').locator('[data-testid^="toast-text"]')).toHaveCount(0);
  });
}

test('WP-015 the application header of an open case has the look of the state of the case, nothing is struck through, and a suspended case has no barrier', async ({ page }) => {
  await answerCases(page, [
    loanCase('done', { endedAt: '2026-01-02T08:00:00Z', endReason: 'COMPLETED' }),
    loanCase('gone', { endedAt: '2026-01-02T08:00:00Z', endReason: 'CANCELLED' }),
    loanCase('paused', { suspendedAt: '2026-01-02T08:00:00Z' }),
    loanCase('live'),
  ]);
  for (const [id, state] of [['done', 'completed'], ['gone', 'cancelled'], ['paused', 'suspended'], ['live', 'active']] as const) {
    await page.goto(`/workflows/${id}`);
    await expect(page.getByText('Loan of Ada')).toBeVisible();
    await expect(page.locator('.v-app-bar')).toHaveClass(new RegExp(`state-${state}`));
    expect(await header(page).evaluate((element) => [element, ...element.querySelectorAll('*')].some((one) => getComputedStyle(one).textDecorationLine.includes('line-through')))).toBe(false);
    await expect(page.getByTestId('barrier')).toHaveCount(0);
  }
});
