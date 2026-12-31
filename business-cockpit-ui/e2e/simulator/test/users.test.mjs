import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import yaml from 'js-yaml';
import { defaultUsers } from '../src/simulator.ts';

// The realm of the local Keycloak of the backend. It holds every user of the simulator.
const realm = JSON.parse(readFileSync(new URL('../../../../business-cockpit-backend/keycloak/realm.json', import.meta.url), 'utf8'));
const realmUsers = realm.users.filter((user) => !user.serviceAccountClientId);
const blueprints = process.env.BC_BLUEPRINTS ?? join(import.meta.dirname, '../../live/blueprints');

const describeSimulatorUser = ({ id, email, firstName, lastName, groups }) => ({ id, email, firstName, lastName, groups: [...groups].sort() });
const describeRealmUser = (user) => ({
  id: user.username,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  groups: (user.groups ?? []).map((path) => path.replace(/^\//, '')).sort(),
});
const byId = (a, b) => a.id.localeCompare(b.id);

function simulatorFilesOf(folder) {
  return readdirSync(folder).flatMap((name) => {
    if (name === 'node_modules' || name === '.git' || name === 'target') return [];
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return simulatorFilesOf(path);
    return name === 'dev-shell-simulator.yaml' ? [path] : [];
  });
}

test('PKG-071 BE-036 the simulator and keycloak/realm.json have the same users with the same names, e-mail addresses and groups', () => {
  assert.deepEqual(realmUsers.map(describeRealmUser).sort(byId), defaultUsers.map(describeSimulatorUser).sort(byId));
});

test('BE-036 the realm defines every group a user of the realm or of the simulator is in, and no other', () => {
  const inUse = new Set([...defaultUsers.flatMap((user) => user.groups), ...realmUsers.flatMap((user) => describeRealmUser(user).groups)]);
  assert.deepEqual(realm.groups.map((group) => group.name).sort(), [...inUse].sort());
  for (const group of realm.groups) assert.equal(group.path, `/${group.name}`);
});

test('PKG-071 every user of the loan service is offered, with the groups the loan service gives', () => {
  const file = new URL('../../../../showcase-package/simulator/application/src/main/resources/application.yaml', import.meta.url);
  const usersOfTheLoanService = yaml.load(readFileSync(file, 'utf8'))['dev-shell-simulator'].users;
  assert.ok(usersOfTheLoanService.length > 0);
  for (const user of usersOfTheLoanService) {
    const offered = defaultUsers.find((one) => one.id === user.id);
    assert.equal(offered?.lastName, user['last-name'], user.id);
    for (const group of user.groups.split(',').filter(Boolean)) assert.ok(offered.groups.includes(group), `${user.id} lacks ${group}`);
  }
});

test('BE-036 every user has a password which equals the name', () => {
  for (const user of realmUsers) {
    assert.deepEqual(user.credentials?.map(({ type, value, temporary }) => ({ type, value, temporary })), [{ type: 'password', value: user.username, temporary: false }], user.username);
  }
});

test('PKG-071 visitor is in no group, officer is in LOAN_OFFICERS', () => {
  assert.deepEqual(defaultUsers.find((user) => user.id === 'visitor')?.groups, []);
  assert.deepEqual(defaultUsers.find((user) => user.id === 'officer')?.groups, ['LOAN_OFFICERS']);
});

test('PKG-071 every user and every group of the dev-shell-simulator.yaml files of the blueprints is offered', (context) => {
  if (!existsSync(blueprints)) return context.skip(`no blueprints at ${blueprints}`);
  const files = simulatorFilesOf(blueprints);
  assert.ok(files.length > 0, 'no dev-shell-simulator.yaml found');
  for (const file of files) {
    for (const user of yaml.load(readFileSync(file, 'utf8'))['dev-shell-simulator'].users) {
      const offered = defaultUsers.find((one) => one.id === user.id);
      assert.ok(offered, `${user.id} of ${file} is not offered`);
      for (const group of String(user.groups ?? '').split(',').filter(Boolean)) assert.ok(offered.groups.includes(group), `${user.id} lacks ${group} of ${file}`);
    }
  }
});
