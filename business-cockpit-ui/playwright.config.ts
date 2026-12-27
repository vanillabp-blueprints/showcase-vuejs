import { defineConfig, devices, type Project } from '@playwright/test';

const address = 'http://127.0.0.1:5173';
const devShellVueAddress = 'http://127.0.0.1:5174';
const devShellReactAddress = 'http://127.0.0.1:5176';
const devShellAngularAddress = 'http://127.0.0.1:5177';

// The test of EXT-058 starts the whole stack itself (docker compose, the backend, the nginx image), so it runs apart: BC_LIVE=1.
const live = process.env.BC_LIVE === '1';

// These specs measure heap, DOM nodes and dropped frames, which a busy machine disturbs, so each file runs alone, after all other projects.
const measuringSpecs = ['scrolling', 'measure', 'listCap', 'paging'];
const measuringSpec = new RegExp(`(${measuringSpecs.join('|')})\\.spec\\.ts$`);

// These tests change a source file of a dev shell and put it back, which every other test of that dev shell would see. So they
// run after all of them.
const hotReload = /hot module replacement/;

const ordinaryProjects: Project[] = [
  { name: 'chromium', testIgnore: measuringSpec, use: { ...devices['Desktop Chrome'] } },
  // The dev shell of Vue, with a small module of its own, against the TypeScript simulator.
  { name: 'dev-shell-vue', testDir: 'packages/bc-dev-shell-vue/test', grepInvert: hotReload, use: { ...devices['Desktop Chrome'], baseURL: devShellVueAddress } },
  // The dev shell of React, with a small module of its own, against the same simulator.
  { name: 'dev-shell-react', testDir: 'packages/bc-dev-shell-react/test', grepInvert: hotReload, use: { ...devices['Desktop Chrome'], baseURL: devShellReactAddress } },
  // The dev shell of Angular (zoneless), with a small module of its own, against the same simulator.
  { name: 'dev-shell-angular', testDir: 'packages/bc-dev-shell-angular/test', grepInvert: hotReload, use: { ...devices['Desktop Chrome'], baseURL: devShellAngularAddress } },
  // The cockpit and the dev shell show the same parts of the vue-module, the react-module and the angular-module, and their chains of elements and styles are compared.
  { name: 'compare', testDir: 'e2e/compare/test', use: { ...devices['Desktop Chrome'] } },
  // The conformance test of the VanillaBP module kit runs its React, Vue and Angular modules in the cockpit against the simulator.
  { name: 'conformance', testDir: 'e2e/conformance/test', use: { ...devices['Desktop Chrome'] } },
];

const hotReloadProjects: Project[] = ordinaryProjects
  .filter(({ name }) => name!.startsWith('dev-shell-'))
  .map((project) => ({ ...project, name: `hot-reload-of-${project.name}`, grepInvert: undefined, grep: hotReload, dependencies: ordinaryProjects.map(({ name }) => name!) }));

// A chain: each measuring spec waits for the project before it, so that one runs at a time.
const measuringProjects = measuringSpecs.reduce<Project[]>((chain, spec) => {
  const before = chain.length === 0 ? hotReloadProjects : [chain[chain.length - 1]];
  return [...chain, {
    name: `alone-${spec}`,
    testMatch: new RegExp(`${spec}\\.spec\\.ts$`),
    fullyParallel: false,
    dependencies: before.map((project) => project.name),
    use: { ...devices['Desktop Chrome'] },
  }];
}, []);

// Firefox limits the height of an element more than Chromium, so the end of a long list is proven there too.
const firefox: Project = {
  name: 'firefox',
  grep: /SRCH-025/,
  fullyParallel: false,
  dependencies: [measuringProjects[measuringProjects.length - 1].name],
  use: { ...devices['Desktop Firefox'] },
};

export default defineConfig({
  testDir: 'packages/ui/e2e',
  fullyParallel: true,
  use: { baseURL: address },
  projects: live ? [{ name: 'live', testDir: 'e2e/live/test', use: { ...devices['Desktop Chrome'] } }] : [...ordinaryProjects, ...hotReloadProjects, ...measuringProjects, firefox],
  // The tests answer every request of the GUI API themselves, so no backend is needed.
  webServer: live ? [] : [
    // The tests reach the dev server directly, not through the port forward of a dev container, so its hot reload socket must not move by HOST_PORTOFFSET.
    { command: 'npm run dev', url: address, reuseExistingServer: true, env: { HOST_PORTOFFSET: '0' } },
    { command: 'node packages/bc-dev-shell-vue/test-app/simulator.ts', url: 'http://127.0.0.1:8082/official-api/gui/api/v1/usertask/task-filler-20', reuseExistingServer: true },
    { command: 'node e2e/compare/app/simulator.ts', url: 'http://127.0.0.1:8084/official-api/gui/api/v1/usertask/onboarding-welcome', reuseExistingServer: true },
    { command: 'npx vite e2e/compare/app', url: 'http://127.0.0.1:5175', reuseExistingServer: true },
    { command: 'npx vite e2e/compare/app-react', url: 'http://127.0.0.1:5178', reuseExistingServer: true },
    // The Angular apps are served by ng serve of the Angular CLI (component HMR), not by a Vite plugin.
    { command: 'npx ng serve', cwd: 'e2e/compare', url: 'http://127.0.0.1:5179', reuseExistingServer: true, timeout: 180_000 },
    { command: 'node e2e/conformance/simulator.ts', url: 'http://127.0.0.1:8085/gui/api/v1/app/info', reuseExistingServer: true },
    { command: 'npx vite --config e2e/conformance/vite.config.ts', url: 'http://127.0.0.1:5180', reuseExistingServer: true },
    { command: 'npx vite packages/bc-dev-shell-vue/test-app', url: devShellVueAddress, reuseExistingServer: true },
    { command: 'npx vite packages/bc-dev-shell-react/test-app', url: devShellReactAddress, reuseExistingServer: true },
    { command: 'npx ng serve', cwd: 'packages/bc-dev-shell-angular', url: devShellAngularAddress, reuseExistingServer: true, timeout: 180_000 },
  ],
});
