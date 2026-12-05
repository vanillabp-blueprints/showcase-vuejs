import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { cockpitAddress, setUpTheConformanceData, signInTheTestUser, userTaskPages } from '../setup';

const run = promisify(execFile);
const conformanceFolder = join(import.meta.dirname, '../dist');

// The cockpit breaks the minimum when this fails: the test of the kit is not to be changed, the cockpit is.
test('EXT-040 the conformance test of the VanillaBP module kit passes for its React, Vue and Angular modules', async ({ request }, testInfo) => {
  test.setTimeout(180_000);
  await setUpTheConformanceData(request);
  await signInTheTestUser(request);
  const storageState = testInfo.outputPath('user.json');
  await request.storageState({ path: storageState });

  const pages = userTaskPages.map(({ moduleId, userTaskId }) => `${moduleId}=/tasks/${userTaskId}`).join(' ');
  const outcome = await run('node', ['--test', 'cockpit.test.js'], {
    cwd: conformanceFolder,
    env: { ...process.env, BC_COCKPIT_URL: cockpitAddress, BC_USER_TASK_PAGES: pages, BC_STORAGE_STATE: storageState, FORCE_COLOR: '0' },
  }).catch((failure) => failure as { stdout: string; stderr: string; code: number });

  const report = `${outcome.stdout}\n${outcome.stderr}`;
  expect(report, report).toMatch(/ℹ fail 0/);
  // The test itself (1) and six checks for each of the three modules.
  expect(report, report).toMatch(/ℹ pass 19\b/);
  expect((outcome as { code?: number }).code ?? 0, report).toBe(0);
});
