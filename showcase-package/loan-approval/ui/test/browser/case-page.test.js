// The browser tests of the case page of a loan request: the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry WorkflowPage names the
// page, the areas are drawn, and they work against a module API which the test answers in the
// browser. What the module does when the advisor is changed, who may do it and what it records is
// proven by ChangeAdvisorIT; the dev shell test runs the page against the real application.
//
// `npm test` builds before it runs these tests; they read dist/micro-frontends.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { startServer } from './server.js';

const projectDir = resolve(import.meta.dirname, '..', '..');
const microFrontends = join(projectDir, 'dist', 'micro-frontends');
const hostBundle = join(projectDir, 'build', 'test-host-case-page.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENTS = {
  all: `loan-approval-${BUILD_ID}-loan-approval--page`,
  information: `loan-approval-${BUILD_ID}-loan-approval--information`,
  actions: `loan-approval-${BUILD_ID}-loan-approval--actions`,
};
const WORKFLOW = { id: 'wf-1', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval' };
const CASE_PATH = '/wm/loan-approval/api/loan-requests/LR-2026-000001';
const CASE = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Jane Roe',
  customerNumber: 'C-100001',
  customerPhone: '+43 660 1234567',
  advisor: 'alice',
  amount: 25000,
  termMonths: 60,
  purpose: 'A new kitchen',
  status: { en: 'Requested', de: 'Angefragt' },
  promisedAnswerDate: '2026-12-01',
  allowedActions: ['CHANGE_ADVISOR'],
};

let server;
let browser;

before(async () => {
  if (!existsSync(join(microFrontends, 'bc-manifest.json'))) {
    throw new Error('dist/micro-frontends/bc-manifest.json is missing. Run `npm run build` before these tests.');
  }
  await build({ entryPoints: [join(import.meta.dirname, 'page.js')], bundle: true, format: 'esm', outfile: hostBundle, logLevel: 'warning' });
  server = await startServer({
    files: { '/': join(import.meta.dirname, 'index.html'), '/host.js': hostBundle },
    folders: { '/wm/loan-approval/': microFrontends },
  });
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  await server?.close();
});

/**
 * Answers the module API of the case in the browser. GET returns `cases[0]`, and `cases[1]` once
 * the advisor was changed. PUT answers `changeStatus` (204 by default) with `problems` as the body
 * of a 400, and keeps every body sent.
 */
async function openPage({ cases = [CASE, { ...CASE, advisor: 'erin' }], getStatus = 200, changeStatus = 204, problems = [], query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const sent = [];
  await page.route(`**${CASE_PATH}`, (route) => (getStatus === 200
    ? route.fulfill({ json: sent.length === 0 || changeStatus !== 204 ? cases[0] : cases[1] })
    : route.fulfill({ status: getStatus })));
  await page.route(`**${CASE_PATH}/advisor`, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(changeStatus === 400 ? { status: 400, json: { problems } } : { status: changeStatus });
  });
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, sent };
}

const show = (page, workflow = WORKFLOW) => page.evaluate((data) => window.bcTest.showCasePage('loan-approval', data), workflow);

describe('the data entry WorkflowPage', () => {
  it('names the page and the web components for a loan request, and nothing for another process', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (workflow) => [
      await window.bcTest.host.ask('loan-approval', 'WorkflowPage', workflow),
      await window.bcTest.host.ask('loan-approval', 'WorkflowPage', { ...workflow, bpmnProcessId: 'credit_check' }),
    ], WORKFLOW);
    assert.deepEqual(answers, [{ entry: 'LoanApprovalPage', element: ELEMENTS }, undefined]);
    await page.close();
  });
});

describe('the case page in the host of the module kit', () => {
  it('11.5 shows the details of the loan request in the area information and the action in the area actions', async () => {
    const { page, pageErrors } = await openPage();
    const drawn = await show(page);
    assert.deepEqual(drawn.areas.sort(), ['actions', 'information']);
    await page.getByTestId('case-number').waitFor();
    assert.equal(await page.getByTestId('case-number').textContent(), 'LR-2026-000001');
    assert.equal(await page.getByTestId('case-customer').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('case-customer-number').textContent(), 'C-100001');
    assert.equal(await page.getByTestId('case-phone').textContent(), '+43 660 1234567');
    assert.equal(await page.getByTestId('case-advisor').textContent(), 'alice');
    assert.equal(await page.getByTestId('case-amount').textContent(), '25,000.00 EUR');
    assert.equal(await page.getByTestId('case-term').textContent(), '60 months');
    assert.equal(await page.getByTestId('case-purpose').textContent(), 'A new kitchen');
    assert.equal(await page.getByTestId('case-status').textContent(), 'Requested');
    assert.equal(await page.getByTestId('case-credit-score').count(), 0, 'the score is not there before it is known');
    assert.equal(await page.getByTestId('case-risk-class').count(), 0);
    await page.getByTestId('change-advisor').waitFor();
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 shows score and risk class once the module gives them, in the language of the user', async () => {
    const known = { ...CASE, creditScore: 640, riskClass: { en: 'Low', de: 'Niedrig' }, status: { en: 'Credit check', de: 'Bonitätsprüfung' } };
    const { page } = await openPage({ cases: [known, known], query: '?language=de' });
    await show(page);
    await page.getByTestId('case-credit-score').waitFor();
    assert.equal(await page.getByTestId('case-credit-score').textContent(), '640');
    assert.equal(await page.getByTestId('case-risk-class').textContent(), 'Niedrig');
    assert.equal(await page.getByTestId('case-status').textContent(), 'Bonitätsprüfung');
    assert.equal(await page.getByTestId('case-amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('change-advisor').textContent(), 'Berater ändern');
    await page.close();
  });

  it('11.5 does not show "Change advisor" when the module does not list it', async () => {
    const { page } = await openPage({ cases: [{ ...CASE, allowedActions: [] }, CASE] });
    await show(page);
    await page.getByTestId('no-actions').waitFor();
    assert.equal(await page.getByTestId('change-advisor').count(), 0);
    await page.close();
  });

  it('AC-06 "Change advisor" sends the user name, tells the user, and the details show the new advisor', async () => {
    const { page, sent, pageErrors } = await openPage();
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('erin');
    await page.getByTestId('change-advisor-submit').click();

    await page.getByTestId('change-advisor').waitFor();
    assert.deepEqual(sent, [{ advisor: 'erin' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The advisor is changed.', sticky: false },
    ]);
    await page.getByTestId('case-advisor').and(page.getByText('erin')).waitFor();
    assert.deepEqual(await page.evaluate(() => window.bcTest.errors), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 shows what the module names wrong, and the form stays open', async () => {
    const { page } = await openPage({ changeStatus: 400, problems: [{ field: 'advisor', code: 'SAME' }] });
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('alice');
    await page.getByTestId('change-advisor-submit').click();
    await page.getByTestId('new-advisor-problem').waitFor();
    assert.equal(await page.getByTestId('new-advisor-problem').textContent(), 'This advisor has the case already.');
    assert.equal(await page.getByTestId('change-advisor-submit').isEnabled(), true);
    await page.close();
  });

  it('11.5 says why when the case ended meanwhile, and loads the case again', async () => {
    const { page } = await openPage({ changeStatus: 409, cases: [CASE, { ...CASE, allowedActions: [] }] });
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('erin');
    await page.getByTestId('change-advisor-submit').click();
    await page.getByTestId('case-problem-hasEnded').waitFor();
    assert.equal(await page.getByTestId('case-problem-hasEnded').textContent(), 'The case has ended meanwhile. The advisor cannot be changed any more.');
    await page.close();
  });

  it('11.5 says so when the module does not know the case', async () => {
    const { page } = await openPage({ getStatus: 404 });
    await show(page);
    await page.getByTestId('case-problem-notFound').waitFor();
    assert.equal(await page.getByTestId('case-details').count(), 0);
    await page.close();
  });
});
