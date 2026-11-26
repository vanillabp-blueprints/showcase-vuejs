import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { createPageLoader } from '../src/pageLoader.ts';
import { cutPageAtLimit, isCapped, listedRowsOf, rowsAllowedOf, showsNoticeAfterRow } from '../src/listLimit.ts';
import { whenTasksChange, listenersHeard, tellListeners } from '../src/taskChangeListeners.ts';

const pause = 100;

// A list as the loader sees it: the pages wanted, the answers pending, a log of what was asked.
const listWith = (wanted) => {
  const asked = [];
  const answers = [];
  let rows = {};
  const loader = createPageLoader({
    pause,
    wantedPages: () => wanted.pages,
    fetchPage: (number) => {
      asked.push(number);
      return new Promise((answer) => answers.push(() => { loader.hold({ ...loader.held(), [number]: [`row of ${number}`] }); answer(); }));
    },
    onChange: (held) => { rows = held; },
    onFailure: () => {},
  });
  return { loader, asked, answers, rows: () => rows };
};

test('SRCH-029 several pages asked for fast one after the other all load', async () => {
  const wanted = { pages: [0, 1, 2] };
  const list = listWith(wanted);
  list.loader.loadMissing();
  assert.deepEqual(list.asked, [0, 1, 2]);
  list.answers.forEach((answer) => answer());
  await new Promise((later) => setImmediate(later));
  assert.deepEqual(Object.keys(list.rows()), ['0', '1', '2']);
});

test('SRCH-029 a page on its way or held is not asked for again', async () => {
  const wanted = { pages: [0, 1] };
  const list = listWith(wanted);
  list.loader.loadMissing();
  list.loader.loadMissing();
  assert.deepEqual(list.asked, [0, 1]);
  list.answers[0]();
  await new Promise((later) => setImmediate(later));
  list.loader.loadMissing();
  assert.deepEqual(list.asked, [0, 1]);
});

test('SRCH-029 fast scroll events load only the range drawn after the pause', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const wanted = { pages: [0, 1] };
  const list = listWith(wanted);
  for (const far of [50, 120, 400, 900]) {
    wanted.pages = [far - 1, far, far + 1];
    list.loader.scrolled();
    context.mock.timers.tick(pause / 4);
  }
  assert.deepEqual(list.asked, []);
  context.mock.timers.tick(pause);
  assert.deepEqual(list.asked, [899, 900, 901]);
});

test('SRCH-029 a window which moves on next to the held pages loads at once', () => {
  const wanted = { pages: [0, 1] };
  const list = listWith(wanted);
  list.loader.hold({ 0: ['a'], 1: ['b'] });
  wanted.pages = [1, 2];
  list.loader.scrolled();
  assert.deepEqual(list.asked, [2]);
});

test('SRCH-029 opening the list twice adds no second subscription, and closing frees its rows', () => {
  const heard = [];
  const open = () => {
    const list = listWith({ pages: [0] });
    list.loader.hold({ 0: ['a'] });
    return { list, stop: whenTasksChange((ids) => heard.push(ids)) };
  };
  const first = open();
  first.stop();
  first.list.loader.close();
  assert.deepEqual(first.list.rows(), {});
  const second = open();
  assert.equal(listenersHeard(), 1);
  tellListeners(['t1']);
  assert.deepEqual(heard, [['t1']]);
  second.stop();
  assert.equal(listenersHeard(), 0);
});

test('SRCH-029 a closed loader asks for nothing more and keeps no timer', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const wanted = { pages: [0] };
  const list = listWith(wanted);
  wanted.pages = [500];
  list.loader.scrolled();
  list.loader.close();
  context.mock.timers.tick(pause * 2);
  assert.deepEqual(list.asked, []);
});

test('SRCH-029 a capped list is not longer than the limit, shows the real total, and cuts the page that crosses the limit', () => {
  assert.equal(listedRowsOf(1_000_000, 100_000), 100_000);
  assert.equal(listedRowsOf(99_999, 100_000), 99_999);
  assert.equal(isCapped(100_001, 100_000), true);
  assert.equal(isCapped(100_000, 100_000), false);
  const page = Array.from({ length: 20 }, (_, index) => index);
  assert.equal(cutPageAtLimit(page, 4, 20, 90).length, 10);
  assert.equal(cutPageAtLimit(page, 3, 20, 90).length, 20);
  assert.equal(cutPageAtLimit(page, 5, 20, 90).length, 0);
});

test('SRCH-029 rows a live update added above the limit stay', () => {
  assert.equal(rowsAllowedOf(100_000, 0), 100_000);
  assert.equal(rowsAllowedOf(100_000, 3), 100_003);
});

test('SRCH-029 the notice row shows only for a capped list and only after the last row', () => {
  assert.equal(showsNoticeAfterRow(100_000, 99_999, 150_000), true);
  assert.equal(showsNoticeAfterRow(100_000, 5, 150_000), false);
  assert.equal(showsNoticeAfterRow(100_000, 99_999, 100_000), false);
  assert.equal(showsNoticeAfterRow(100_000, 99_999, 50), false);
});

const sourcesOf = (folder) => readdirSync(folder).filter((name) => /\.(ts|vue)$/.test(name)).map((name) => [name, readFileSync(`${folder}/${name}`, 'utf8')]);

test('SRCH-030 the limit is one named constant in a file of its own', () => {
  const sources = sourcesOf(new URL('../src', import.meta.url).pathname);
  const own = sources.find(([name]) => name === 'maxListEntries.ts');
  assert.match(own[1], /export const maxListEntries = 100_000/);
  const repeating = sources.filter(([name, text]) => name !== 'maxListEntries.ts' && /100_?000/.test(text)).map(([name]) => name);
  assert.deepEqual(repeating, []);
  const listCap = sources.find(([name]) => name === 'listCap.ts')[1];
  assert.match(listCap, /from '\.\/maxListEntries'/);
});

test('SRCH-030 a request for a page goes into a queue and the loader has a clean-up step the list calls', () => {
  const sources = sourcesOf(new URL('../src', import.meta.url).pathname);
  const loader = sources.find(([name]) => name === 'pageLoader.ts')[1];
  assert.match(loader, /queue/);
  assert.match(loader, /close/);
  const list = sources.find(([name]) => name === 'TaskList.vue')[1];
  assert.match(list, /loader\.close\(\)/);
  assert.match(list, /stopHearing/);
});
