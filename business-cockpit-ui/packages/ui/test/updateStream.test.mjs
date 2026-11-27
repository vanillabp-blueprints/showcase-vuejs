import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutFirstReload } from '../src/reloadOfStream.ts';

const reload = { id: '', type: 'RELOAD' };
const change = { id: 'a', type: 'UPDATE' };

test('LIVE-024 a list whose first request went out after the stream was open skips the first RELOAD of that stream', () => {
  const read = withoutFirstReload(1);
  assert.deepEqual(read([reload, change], 1), [change]);
  assert.deepEqual(read([reload], 1), [reload]);
});

test('LIVE-024 a list takes the RELOAD of a stream that connected again', () => {
  const read = withoutFirstReload(1);
  assert.deepEqual(read([reload], 2), [reload]);
});

test('LIVE-024 a list whose first request went out before the stream was open takes the first RELOAD', () => {
  const read = withoutFirstReload(undefined);
  assert.deepEqual(read([reload], 1), [reload]);
});
