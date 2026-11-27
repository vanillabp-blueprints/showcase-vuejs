import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hotReloadPortOf } from '../hotReloadPort.ts';

test('PKG-064 without HOST_PORTOFFSET the browser reaches the hot reload socket at the port of the dev server', () => {
  assert.equal(hotReloadPortOf(5173, {}), 5173);
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: '' }), 5173);
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: '0' }), 5173);
});

test('PKG-064 in a dev container the browser outside reaches the hot reload socket at the port plus HOST_PORTOFFSET', () => {
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: '30000' }), 35173);
});

test('PKG-064 an offset which is no whole number or is negative is ignored', () => {
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: 'abc' }), 5173);
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: '-5' }), 5173);
  assert.equal(hotReloadPortOf(5173, { HOST_PORTOFFSET: '70000' }), 5173);
});
