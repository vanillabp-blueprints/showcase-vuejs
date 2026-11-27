import { expect, test } from './fixtures';
import { readFileSync, readdirSync } from 'node:fs';
import { createSettingsService, settingKeyOf, type SettingsEndpoints } from '../src/settingsService';

const sourceFolder = new URL('../src/', import.meta.url);
const sourceFiles = readdirSync(sourceFolder).filter((name) => /\.(ts|vue)$/.test(name));

const endpointsWithCalls = (stored: Record<string, unknown> = {}) => {
  const calls: { read: string[]; written: [string, unknown][] } = { read: [], written: [] };
  const endpoints: SettingsEndpoints = {
    read: async (key) => {
      calls.read.push(key);
      return stored[key];
    },
    write: async (key, value) => {
      calls.written.push([key, value]);
    },
  };
  return { endpoints, calls };
};

test('SET-001 only the settings module talks to the settings endpoints', () => {
  const callers = sourceFiles.filter((name) => /UserSettingsApi|settings\/\{key\}/.test(readFileSync(new URL(name, sourceFolder), 'utf8')));
  expect(callers).toEqual(['settings.ts']);
});

test('SET-002 a setting read once is answered from the cache', async () => {
  const { endpoints, calls } = endpointsWithCalls({ 'bc:language': 'de' });
  const service = createSettingsService(endpoints);

  expect(await service.get('bc:language')).toBe('de');
  expect(await service.get('bc:language')).toBe('de');
  expect(calls.read).toEqual(['bc:language']);
});

test('SET-002 a setting just written is answered from the cache', async () => {
  const { endpoints, calls } = endpointsWithCalls();
  const service = createSettingsService(endpoints);

  service.set('bc:language', 'fr');
  expect(await service.get('bc:language')).toBe('fr');
  expect(calls.read).toEqual([]);
});

test('SET-004 the user interface keeps no setting in the browser', () => {
  const keepers = sourceFiles.filter((name) => /localStorage|sessionStorage|document\.cookie/.test(readFileSync(new URL(name, sourceFolder), 'utf8')));
  expect(keepers).toEqual([]);
});

test('SET-005 a key has colons and no dots', () => {
  expect(settingKeyOf('tasks', 'primaryFilter')).toBe('bc:tasks:primaryFilter');
  expect(settingKeyOf('columns', 'tasks', 'width', 'details.customer.name')).toBe('bc:columns:tasks:width:details:customer:name');
});

test('SET-005 the service refuses a key with a dot', async () => {
  const service = createSettingsService(endpointsWithCalls().endpoints);
  await expect(service.get('bc.language')).rejects.toThrow('.');
  expect(() => service.set('bc.language', 'de')).toThrow('.');
});

test('SET-006 a change reaches the server and the cache at once', async () => {
  const { endpoints, calls } = endpointsWithCalls();
  const service = createSettingsService(endpoints);

  service.set('bc:tasks:primaryFilter', 'mine');
  expect(calls.written).toEqual([['bc:tasks:primaryFilter', 'mine']]);
  expect(await service.get('bc:tasks:primaryFilter')).toBe('mine');
});

test('SET-006 a change that comes often is written once, when it has stopped', async () => {
  const { endpoints, calls } = endpointsWithCalls();
  const service = createSettingsService(endpoints, 50);
  const key = settingKeyOf('columns', 'tasks', 'width', 'name');

  for (const width of [100, 120, 140]) service.setWhileChanging(key, width);
  expect(await service.get(key)).toBe(140);
  expect(calls.written).toEqual([]);
  await expect.poll(() => calls.written).toEqual([[key, 140]]);
});

test('SET-007 a refused write keeps the value in the cache and is no uncaught error', async () => {
  const lost: unknown[] = [];
  const collect = (reason: unknown) => lost.push(reason);
  process.on('unhandledRejection', collect);
  try {
    const service = createSettingsService({ read: async () => undefined, write: async () => { throw { message: '', status: 404 }; } }, 10);
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      service.set('bc:a', 1);
      service.setWhileChanging('bc:b', 2);
      await new Promise((done) => setTimeout(done, 100));
    } finally {
      console.warn = warn;
    }
    expect(lost).toEqual([]);
    expect(await service.get('bc:a')).toBe(1);
    expect(await service.get('bc:b')).toBe(2);
  } finally {
    process.off('unhandledRejection', collect);
  }
});
