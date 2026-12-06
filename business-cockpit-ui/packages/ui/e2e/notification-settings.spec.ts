import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { answerTheCockpit, task } from './cockpitAnswers';

type Configuration = { globalAllViaMedium?: Record<string, boolean>; perWorkflow?: Record<string, { none?: boolean; allViaMedium?: Record<string, boolean> }> };

const media = [{ type: 'email', name: { en: 'Email', de: 'E-Mail' } }, { type: 'sms', name: { en: 'Text message', de: 'SMS' } }];
const workflows = [
  { workflowModuleId: 'orders', bpmnProcessId: 'order', workflowTitle: { en: 'Order of goods', de: 'Warenbestellung' } },
  { workflowModuleId: 'loans', bpmnProcessId: 'loan', workflowTitle: { en: 'Loan' } },
];
const recipients = [{
  medium: 'email',
  name: { en: 'Email' },
  values: [{ type: 'emailAddress', title: { en: 'E-mail address', de: 'E-Mail-Adresse' }, description: { en: 'Where the mails go', de: 'Wohin die Mails gehen' }, value: 'clara@acme.test' }],
}];

const box = (page: Page, testId: string) => page.getByTestId(testId).locator('input');

// The cockpit keeps what is stored, so a reload shows it again.
const open = async (page: Page, stored: Configuration = {}, address = '/notifications', german = false) => {
  await answerTheCockpit(page, [task('t1')]);
  if (german) await page.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ json: 'de' }));
  const puts: Configuration[] = [];
  const recipientPuts: { medium: string; body: unknown }[] = [];
  let configuration = stored;
  await page.route('**/gui/api/v1/notifications/media', (route) => route.fulfill({ json: media }));
  await page.route('**/gui/api/v1/notifications/workflows', (route) => route.fulfill({ json: workflows }));
  await page.route('**/gui/api/v1/notifications/recipient-config', (route) => route.fulfill({ json: recipients }));
  await page.route('**/gui/api/v1/notifications/recipient-config/*', (route) => {
    const body = route.request().postDataJSON() as { emailAddress: string };
    recipientPuts.push({ medium: route.request().url().split('/').pop()!, body });
    if (!body.emailAddress.includes('@')) return route.fulfill({ status: 400, contentType: 'text/plain', body: 'Not one mailbox' });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.route('**/gui/api/v1/notifications/config', (route) => {
    if (route.request().method() === 'PUT') {
      configuration = route.request().postDataJSON() as Configuration;
      puts.push(configuration);
      return route.fulfill({ status: 200, json: {} });
    }
    return route.fulfill({ json: configuration });
  });
  await page.goto(address);
  return { puts, recipientPuts };
};

test('NOTI-001 a menu entry leads to the notification settings', async ({ page }) => {
  await open(page, {}, '/tasks');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-menu-part="notifications"]').click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible();
});

test('NOTI-002 the user chooses for all cases and per kind of case, on which channel, with the names of the language', async ({ page }) => {
  const { puts } = await open(page);
  await expect(page.getByTestId('channel-email')).toHaveText('Email');
  await expect(page.getByTestId('channel-sms')).toHaveText('Text message');
  await expect(page.getByTestId('kind-orders#order')).toHaveText('Order of goods');
  await expect(page.getByTestId('kind-loans#loan')).toHaveText('Loan');

  await box(page, 'notify-all-email').click();
  await expect.poll(() => puts.at(-1)).toEqual({ globalAllViaMedium: { email: true, sms: false }, perWorkflow: {} });

  // A kind of case follows the first row until the user chooses for it.
  await expect(box(page, 'notify-orders#order-email')).toBeChecked();
  await expect(box(page, 'notify-orders#order-email')).toBeDisabled();
  await box(page, 'follow-orders#order').click();
  await box(page, 'notify-orders#order-sms').click();
  await expect.poll(() => puts.at(-1)).toEqual({
    globalAllViaMedium: { email: true, sms: false },
    perWorkflow: { 'orders#order': { allViaMedium: { email: true, sms: true } } },
  });

  await box(page, 'notify-orders#order-email').click();
  await box(page, 'notify-orders#order-sms').click();
  await expect.poll(() => puts.at(-1)?.perWorkflow).toEqual({ 'orders#order': { none: true } });

  await box(page, 'follow-orders#order').click();
  await expect.poll(() => puts.at(-1)?.perWorkflow).toEqual({});
});

test('NOTI-002 the names are shown in the language of the user', async ({ page }) => {
  await open(page, {}, '/benachrichtigungen', true);
  await expect(page.getByTestId('channel-email')).toHaveText('E-Mail');
  await expect(page.getByTestId('kind-orders#order')).toHaveText('Warenbestellung');
  await expect(page.getByTestId('kind-loans#loan')).toHaveText('Loan');
  await expect(page.getByTestId('recipient-email-emailAddress').locator('label').first()).toHaveText('E-Mail-Adresse');
});

test('NOTI-003 the stored settings are shown again after a reload', async ({ page }) => {
  await open(page, {
    globalAllViaMedium: { email: true },
    perWorkflow: { 'orders#order': { allViaMedium: { sms: true } }, 'loans#loan': { none: true } },
  });
  await expect(box(page, 'notify-all-email')).toBeChecked();
  await expect(box(page, 'notify-all-sms')).not.toBeChecked();
  await expect(box(page, 'follow-orders#order')).not.toBeChecked();
  await expect(box(page, 'notify-orders#order-sms')).toBeChecked();
  await expect(box(page, 'notify-orders#order-email')).not.toBeChecked();
  await expect(box(page, 'follow-loans#loan')).not.toBeChecked();
  await expect(box(page, 'notify-loans#loan-email')).not.toBeChecked();

  await box(page, 'notify-all-sms').click();
  await page.reload();
  await expect(box(page, 'notify-all-sms')).toBeChecked();
});

test('NOTI-002 where a channel reaches the user is stored per channel and a refusal is shown at the field', async ({ page }) => {
  const { recipientPuts } = await open(page);
  const field = page.getByTestId('recipient-email-emailAddress').locator('input');
  await expect(field).toHaveValue('clara@acme.test');
  await expect(page.getByTestId('recipient-email-emailAddress')).toContainText('Where the mails go');

  await field.fill('clara@work.test');
  await page.getByTestId('save-recipient-email').click();
  await expect.poll(() => recipientPuts).toEqual([{ medium: 'email', body: { emailAddress: 'clara@work.test' } }]);
  await expect(page.getByTestId('recipient-email-emailAddress')).not.toContainText('Not one mailbox');

  await field.fill('nobody');
  await page.getByTestId('save-recipient-email').click();
  await expect(page.getByTestId('recipient-email-emailAddress')).toContainText('Not one mailbox');
});

test('TF-014 the paths of a mail open the task page and the address shows the path of the language', async ({ page }) => {
  await answerTheCockpit(page, [task('t1')]);
  await page.route(/\/gui\/api\/v1\/usertask\/t1(\?.*)?$/, (route) => route.fulfill({ json: task('t1') }));
  for (const [path, final] of [['/task/t1', /\/tasks\/t1$/], ['/aufgabe/t1', /\/tasks\/t1$/], ['/aufgaben/t1', /\/tasks\/t1$/]] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(final);
  }
  for (const [path, final] of [['/tasks', /\/tasks$/], ['/aufgaben', /\/tasks$/]] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(final);
  }
});
