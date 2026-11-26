import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guiApiBasePathOf, updateStreamUrlOf } from '../src/guiApiBasePath.ts';

test('the base path is the path of the cockpit unless the environment names another', () => {
  assert.equal(guiApiBasePathOf({}), '/gui/api/v1');
  assert.equal(guiApiBasePathOf({ VITE_GUI_API_BASE_PATH: '/official-api/gui/api/v1' }), '/official-api/gui/api/v1');
});

test('the update stream is below the same base path', () => {
  assert.equal(updateStreamUrlOf('/official-api/gui/api/v1'), '/official-api/gui/api/v1/updates');
});
