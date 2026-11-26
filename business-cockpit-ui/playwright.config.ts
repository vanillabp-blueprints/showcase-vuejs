import { defineConfig, devices } from '@playwright/test';

const address = 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: 'packages/ui/e2e',
  fullyParallel: true,
  use: { baseURL: address },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // The tests answer every request of the GUI API themselves, so no backend is needed.
  webServer: { command: 'npm run dev', url: address, reuseExistingServer: true },
});
