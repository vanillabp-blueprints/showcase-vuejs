// The button and the dialog "Start portfolio review" in the dev shell, against the real application
// and the simulator. Nothing of the module is mocked: the dialog calls the API of the module, the
// module asks the simulated cockpit who is logged in, starts the review and reports the case to the
// simulated cockpit, and the test reads the case from that cockpit.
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
const logs = mkdtempSync(join(tmpdir(), 'dev-shell-test-maintenance-'));

const started = [];
let browser;
let simulator;
let devShell;
let applicationUrl;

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
  applicationUrl = `http://127.0.0.1:${applicationPort}`;
  start('simulator', 'java', ['-jar', simulatorJar, `--server.port=${simulatorPort}`]);
  await waitFor('simulator', `${simulator}/simulator/test-api/status`, 90);
  start('application', 'java', [
    '-jar', applicationJar,
    `--server.port=${applicationPort}`,
    `--vanillabp.cockpit.rest.base-url=${simulator}`,
    // The module asks the cockpit who sent a request, and the simulator is the cockpit here.
    `--spring.http.serviceclient.official-gui-api.base-url=${simulator}/official-api`,
    `--core-banking.client.base-url=${simulator}/core-banking`,
    `--credit-agency.client.base-url=${simulator}/credit-agency`,
    // The simulated agency calls this application back with the score.
    `--credit-agency.callback-url=http://127.0.0.1:${applicationPort}/callbacks/credit-agency/`,
    `--e-signature.client.base-url=${simulator}/e-signature`,
    // The simulated e-signature service calls this application back when the customer signs.
    `--e-signature.callback-url=http://127.0.0.1:${applicationPort}/callbacks/e-signature/`,
    `--correspondence.client.base-url=${simulator}/correspondence`,
    // The withdrawal period and the payout run in seconds, so a case reaches its end within a test.
    '--loan-approval.withdrawal-period=PT2S',
    '--loan-approval.large-loan-withdrawal-period=PT6S',
    '--loan-approval.payout-run-cron=*/2 * * * * *',
    // The deadline for missing documents in seconds, so a case closes within a test.
    '--loan-approval.missing-documents-within=PT40S',
    // The agency has 2 days to answer in the bank. A customer it never answers is rated by hand after seconds.
    '--loan-approval.agency-answer-within=PT10S',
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

/** The case of a portfolio review as the simulated cockpit lists it, once it is there. */
async function caseOf(reviewNumber) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await fetch(`${simulator}/official-api/gui/api/v1/workflow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'All', businessIds: [reviewNumber], pageNumber: 0, pageSize: 10 }),
    });
    const found = (await answer.json()).workflows?.[0];
    if (found?.endedAt) return found;
    await new Promise((later) => setTimeout(later, 500));
  }
  throw new Error(`the cockpit does not list the ended case ${reviewNumber}`);
}

describe('the dev shell shows the button "Start portfolio review"', () => {
  it('AC-43 grace, a risk manager, sees it', async () => {
    const grace = await openAs('grace');
    await grace.getByTestId('start-review').waitFor();
    assert.equal(await grace.getByTestId('start-review').textContent(), 'Start portfolio review');
    await grace.close();
  });

  it('AC-43 bob, a risk analyst who works with the module, and john, who has no group, see no button', async () => {
    for (const user of ['bob', 'john']) {
      const page = await openAs(user);
      // The header is drawn after the dev shell asked the simulator for the user. Give it the time.
      await page.waitForTimeout(1000);
      assert.equal(await page.locator('.dev-shell-user').getByText(user).count(), 1, `the dev shell works as ${user}`);
      assert.equal(await page.getByTestId('start-review').count(), 0, user);
      await page.close();
    }
  });
});

describe('the dialog "Start portfolio review" in the dev shell', () => {
  it('AC-43 AC-46 starts a requested review which ends at once, as the register is empty', async () => {
    const page = await openAs('grace');
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();

    await page.getByTestId('review-reason').fill('Quarterly check of the portfolio');
    await page.getByTestId('review-start').click();

    const toast = page.locator('.v-snackbar', { hasText: 'The portfolio review was started. Its number is' });
    await toast.waitFor();
    const number = /PR-\d{4}-\d{6}/.exec(await toast.textContent())?.[0];
    assert.ok(number, 'the notification names the number of the review');
    assert.equal(await page.getByTestId('start-review-form').count(), 0, 'the dialog is closed');

    const shown = await caseOf(number);
    assert.equal(shown.title.en, `Portfolio review ${number}, requested`);
    assert.equal(shown.title.de, `Portfolioprüfung ${number}, angefordert`);
    assert.equal(shown.details.kind.en, 'Requested');
    assert.equal(shown.details.status.en, 'Nothing to review');
    assert.equal(shown.details.status.de, 'Nichts zu prüfen');
    assert.equal(shown.initiator.id, 'grace');
    await page.close();
  });

  it('AC-43 a reason which is missing or too long is explained and creates no case', async () => {
    const page = await openAs('grace');
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();

    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'This field is required.');
    await page.getByTestId('review-reason').fill('x'.repeat(201));
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'The reason has at most 200 characters.');

    assert.equal(await page.getByTestId('start-review-form').count(), 1, 'the dialog stays open');
    assert.equal(await page.locator('.v-snackbar', { hasText: 'was started' }).count(), 0);
    await page.close();
  });

  it('shows the button and the dialog in German when the user chooses German', async () => {
    const page = await openAs('grace');
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await page.getByTestId('start-review').getByText('Portfolioprüfung starten').waitFor();
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();
    assert.equal(await page.getByTestId('review-cancel').textContent(), 'Abbrechen');
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'Dieses Feld ist erforderlich.');
    await page.close();
  });
});
