// The button and the form in the dev shell, against the real application and the simulator. Nothing
// of the module is mocked: the form calls the API of the module, the module reads the customer
// from the simulated core banking, creates the loan request and reports the case to the simulated
// cockpit, and the test reads the case from that cockpit.
//
// The test starts what it needs and stops it at the end, also when a test fails: the simulator,
// the application (the jars of `mvn verify`), and the dev server of the dev shell. Each one gets a
// free port. Run `mvn verify` before, it builds the two jars.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';

const projectDir = resolve(import.meta.dirname, '..', '..');
const root = resolve(projectDir, '..', '..');
const simulatorJar = join(root, 'simulator', 'application', 'target', 'simulator-application-0.1.0-SNAPSHOT-runnable.jar');
const applicationJar = join(root, 'application', 'target', 'showcase-application.jar');
const logs = mkdtempSync(join(tmpdir(), 'dev-shell-test-'));

const started = [];
let browser;
let simulator;
let devShell;

const freePort = () => new Promise((done, fail) => {
  const probe = createServer();
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
  probe.on('error', fail);
});

/** Starts a process of its own group, so the end of the test can stop it with everything it started. */
function start(name, command, args, options = {}) {
  const log = openSync(join(logs, `${name}.log`), 'w');
  const child = spawn(command, args, { ...options, detached: true, stdio: ['ignore', log, log] });
  started.push(child);
  return child;
}

const stopAll = () => {
  for (const child of started) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // It ended already.
    }
  }
};
process.on('exit', stopAll);

async function waitFor(name, url, seconds) {
  const giveUpAt = Date.now() + seconds * 1000;
  while (Date.now() < giveUpAt) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not there yet.
    }
    await new Promise((later) => setTimeout(later, 500));
  }
  const log = existsSync(join(logs, `${name}.log`)) ? readFileSync(join(logs, `${name}.log`), 'utf8').split('\n').slice(-30).join('\n') : '';
  throw new Error(`${name} does not answer at ${url} within ${seconds} seconds. The end of its log:\n${log}`);
}

before(async () => {
  for (const jar of [simulatorJar, applicationJar]) {
    if (!existsSync(jar)) throw new Error(`${jar} is missing. Run \`mvn verify\` in the root of the project before these tests.`);
  }
  const [simulatorPort, applicationPort, devShellPort] = [await freePort(), await freePort(), await freePort()];
  simulator = `http://127.0.0.1:${simulatorPort}`;
  start('simulator', 'java', ['-jar', simulatorJar, `--server.port=${simulatorPort}`]);
  await waitFor('simulator', `${simulator}/simulator/test-api/status`, 90);
  start('application', 'java', [
    '-jar', applicationJar,
    `--server.port=${applicationPort}`,
    `--vanillabp.cockpit.rest.base-url=${simulator}`,
    `--core-banking.client.base-url=${simulator}/core-banking`,
    `--vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-approval`,
    `--vanillabp.workflow-modules.loan-maintenance.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-maintenance`,
  ]);
  await waitFor('application', `http://127.0.0.1:${applicationPort}/loan-approval/api/status`, 180);
  start('dev-shell', process.execPath, [join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js')], {
    cwd: projectDir,
    env: { ...process.env, DEV_SHELL_PORT: String(devShellPort), SIMULATOR_ADDRESS: simulator, WORKFLOW_MODULE_ADDRESS: `http://127.0.0.1:${applicationPort}` },
  });
  devShell = `http://127.0.0.1:${devShellPort}`;
  await waitFor('dev-shell', devShell, 60);
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  stopAll();
  rmSync(logs, { recursive: true, force: true });
});

/**
 * Opens the dev shell as a user. The simulator plays the login: a request to it chooses the user and
 * sets the login cookie, which the dev shell and its simulator read like the cockpit reads the
 * cookie of a login. The dev shell asks for the user when it opens, so the cookie comes first.
 */
async function openAs(user) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const chosen = await page.request.post(`${devShell}/dev-shell/user/${user}`);
  assert.ok(chosen.ok(), `the simulator knows the user ${user}`);
  await page.goto(devShell);
  await page.locator('.dev-shell-user').getByText(user, { exact: true }).waitFor();
  return page;
}

/** The case of a loan request as the simulated cockpit lists it. */
async function caseOf(loanRequestNumber) {
  const answer = await fetch(`${simulator}/official-api/gui/api/v1/workflow`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'All', businessIds: [loanRequestNumber], pageNumber: 0, pageSize: 10 }),
  });
  return (await answer.json()).workflows?.[0];
}

async function fillIn(page, changes = {}) {
  const values = { customerNumber: 'C-100001', amount: '25000', termMonths: '60', purpose: 'A new kitchen', documentType: 'Proof of income', archiveReference: 'ARC-1001', ...changes };
  await page.getByTestId('customer-number').fill(values.customerNumber);
  await page.getByTestId('amount').fill(values.amount);
  await page.getByTestId('term-months').fill(values.termMonths);
  await page.getByTestId('purpose').fill(values.purpose);
  await page.getByTestId('document-type').first().selectOption({ label: values.documentType });
  await page.getByTestId('archive-reference').first().fill(values.archiveReference);
}

describe('the dev shell shows the button "Request a loan"', () => {
  it('AC-07 alice, an advisor, sees it, and john, who has no group, does not', async () => {
    const alice = await openAs('alice');
    await alice.getByTestId('request-loan').waitFor();
    assert.equal(await alice.getByTestId('request-loan').textContent(), 'Request a loan');
    await alice.close();

    const john = await openAs('john');
    // The header is drawn after the dev shell asked the simulator for the user. Give it the time.
    await john.waitForTimeout(1000);
    assert.equal(await john.locator('.dev-shell-user').getByText('john').count(), 1, 'the dev shell works as john');
    assert.equal(await john.getByTestId('request-loan').count(), 0);
    await john.close();
  });

  it('AC-07 lea, a team lead, sees no button either', async () => {
    const lea = await openAs('lea');
    await lea.waitForTimeout(1000);
    assert.equal(await lea.getByTestId('request-loan').count(), 0);
    await lea.close();
  });
});

describe('the form "Request a loan" in the dev shell', () => {
  it('AC-01 creates a loan request, which is a case with the status Requested', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();

    await fillIn(page);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    await page.getByTestId('request').click();

    const toast = page.locator('.v-snackbar', { hasText: 'The loan request was created. Its number is' });
    await toast.waitFor();
    const number = /LR-\d{4}-\d{6}/.exec(await toast.textContent())?.[0];
    assert.ok(number, 'the notification names the number of the loan request');
    assert.equal(await page.getByTestId('start-form').count(), 0, 'the dialog is closed');

    let shown;
    for (let attempt = 0; attempt < 60 && !shown; attempt += 1) {
      shown = await caseOf(number);
      if (!shown) await page.waitForTimeout(500);
    }
    assert.ok(shown, `the cockpit lists the case ${number}`);
    assert.equal(shown.title.en, `Loan request ${number}, Jane Roe, 25,000.00 EUR`);
    assert.equal(shown.title.de, `Kreditantrag ${number}, Jane Roe, 25.000,00 EUR`);
    assert.equal(shown.details.status.en, 'Requested');
    assert.equal(shown.details.advisor, 'alice');
    await page.close();
  });

  it('AC-02 values the bank does not accept create no case and are explained', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();

    for (const [changes, field, message] of [
      [{ amount: '999.99' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
      [{ amount: '250000.01' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
      [{ termMonths: '11' }, 'termMonths', 'The term is between 12 and 120 months.'],
      [{ termMonths: '121' }, 'termMonths', 'The term is between 12 and 120 months.'],
      [{ customerNumber: 'C-999999' }, 'customerNumber', 'There is no customer with this number.'],
    ]) {
      await fillIn(page, changes);
      if (field === 'customerNumber') await page.getByTestId('problem-customerNumber').waitFor();
      await page.getByTestId('request').click();
      assert.equal(await page.getByTestId(`problem-${field}`).textContent(), message);
      assert.equal(await page.getByTestId('start-form').count(), 1, 'the dialog stays open');
    }
    assert.equal(await page.locator('.v-snackbar', { hasText: 'was created' }).count(), 0);
    await page.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const page = await openAs('alice');
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await page.getByTestId('request-loan').getByText('Kredit beantragen').waitFor();
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();
    assert.equal(await page.getByTestId('cancel').textContent(), 'Abbrechen');
    await page.getByTestId('request').click();
    assert.equal(await page.getByTestId('problem-customerNumber').textContent(), 'Dieses Feld ist erforderlich.');
    await page.close();
  });
});
