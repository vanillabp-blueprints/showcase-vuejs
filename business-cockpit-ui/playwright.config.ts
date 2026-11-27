import { defineConfig, devices } from '@playwright/test';

const address = 'http://127.0.0.1:5173';
const devShellVueAddress = 'http://127.0.0.1:5174';

export default defineConfig({
  testDir: 'packages/ui/e2e',
  fullyParallel: true,
  use: { baseURL: address },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // The dev shell of Vue, with a small module of its own, against the TypeScript simulator.
    { name: 'dev-shell-vue', testDir: 'packages/bc-dev-shell-vue/test', use: { ...devices['Desktop Chrome'], baseURL: devShellVueAddress } },
    // Firefox limits the height of an element more than Chromium, so the end of a long list is proven there too.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /SRCH-025/ },
  ],
  // The tests answer every request of the GUI API themselves, so no backend is needed.
  webServer: [
    { command: 'npm run dev', url: address, reuseExistingServer: true },
    { command: 'node packages/bc-dev-shell-vue/test-app/simulator.ts', url: 'http://127.0.0.1:8082/gui/api/v1/app/info', reuseExistingServer: true },
    { command: 'npx vite packages/bc-dev-shell-vue/test-app', url: devShellVueAddress, reuseExistingServer: true },
  ],
});
