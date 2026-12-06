import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, berta, clara, task } from './cockpitAnswers';
import { serveTheModules } from './modulesServed';

const loanTask = (id: string) =>
  task(id, { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', taskDefinition: 'approveLoan', details: { amount: 500 }, workflowModuleUri: '/wm/vue-module', assignee: clara, candidateUsers: [berta], title: { en: `Loan ${id}` } });

// The language of the user is a setting on the server.
const openTheTask = async (page: Page, german = false) => {
  const tasks = [loanTask('t1')];
  await answerTheCockpit(page, tasks);
  await serveTheModules(page, ['vue-module']);
  if (german) await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ json: 'de' }));
  await page.route(/\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: tasks[0] }) : route.fallback());
  let release: (events: string) => void = () => undefined;
  const opened = new Promise<string>((resolve) => { release = resolve; });
  let connections = 0;
  await page.route('**/gui/api/v1/updates', async (route) => {
    connections += 1;
    if (connections > 1) return;
    await route.fulfill({ contentType: 'text/event-stream', body: await opened });
  });
  await page.goto(german ? '/aufgaben/t1' : '/tasks/t1');
  await expect(page.getByRole('button', { name: german ? 'Genehmigen' : 'Approve' })).toBeVisible();
  return () =>
    release(`event: UserTask\ndata: ${JSON.stringify([{ event: { id: 't1', name: 'UserTask', type: 'UPDATE', initiatorKind: 'USER', initiator: berta.id }, source: 'UserTask', timestamp: 1, workflowModuleId: 'vue-module' }])}\n\n`);
};

test('I18N-008 the toast of the cockpit and the toast of a module are in the default language, and in the language the user chose', async ({ page }) => {
  const deliver = await openTheTask(page);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('toast-text-success')).toHaveText('Loan approved');
  await page.getByTestId('toast-text-success').click();
  deliver();
  await expect(page.getByTestId('toast-text-info')).toHaveText(`${berta.displayShort} changed this task.`);
});

test('I18N-008 after a change of the language the toast of the cockpit and the text of a module come in the chosen language', async ({ page }) => {
  const deliver = await openTheTask(page, true);
  await page.getByRole('button', { name: 'Genehmigen' }).click();
  await expect(page.getByTestId('toast-text-success')).toHaveText('Darlehen genehmigt');
  deliver();
  await expect(page.getByTestId('toast-text-info')).toHaveText(`${berta.displayShort} hat diese Aufgabe geändert.`);
});
