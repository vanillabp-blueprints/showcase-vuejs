// PKG-032: Renovate groups a framework across all workspaces and leaves the workspaces' own packages alone.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const configuration = JSON.parse(readFileSync('renovate.json', 'utf8'));
const groupRules = configuration.packageRules.filter((rule) => rule.groupName);

function dependenciesOfAllWorkspaces() {
  const folders = [
    ...readdirSync('packages').map((name) => `packages/${name}`),
    'e2e/compare',
  ];
  return new Set(folders.flatMap((folder) => {
    const manifest = JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
    return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies });
  }));
}

function groupOf(name) {
  return groupRules.find((rule) => rule.matchPackageNames.some((pattern) =>
    pattern.startsWith('/') ? new RegExp(pattern.slice(1, -1)).test(name) : pattern === name))?.groupName;
}

test('PKG-032 each framework and the design library has one group', () => {
  const dependencies = dependenciesOfAllWorkspaces();
  const expected = {
    vue: ['vue', 'vue-router'],
    vuetify: ['vuetify'],
    react: ['react', 'react-dom', '@types/react', '@types/react-dom'],
    angular: ['@angular/core', '@angular/common', '@angular/compiler', '@angular/compiler-cli', '@angular/platform-browser', '@angular/build', '@angular/material'],
    'material-ui': ['@mui/material', '@emotion/react', '@emotion/styled'],
  };
  for (const [group, names] of Object.entries(expected)) {
    for (const name of names) {
      assert.ok(dependencies.has(name), `${name} is no dependency of a workspace`);
      assert.equal(groupOf(name), group, `${name} belongs to the group ${group}`);
    }
  }
});

test('PKG-076 the local registry stays on the major version which takes the token of .npmrc', () => {
  const { allowedVersions } = configuration.packageRules.find((rule) => rule.matchPackageNames.includes('verdaccio/verdaccio'));
  const allowed = new RegExp(allowedVersions.slice(1, -1));
  assert.match('6.12.0', allowed);
  assert.doesNotMatch('7.1.0', allowed);
});

test('PKG-032 the packages between the workspaces are in no group and are not updated', () => {
  assert.equal(configuration.updateInternalDeps ?? false, false);
  for (const name of ['@acme/bc-types', '@acme/bc-module-kit', '@acme/bc-module-host', '@acme/bc-theme']) {
    assert.equal(groupOf(name), undefined);
  }
});
