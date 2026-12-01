import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['E2E_WEB_PORT'] ?? 4202);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.ts',
  // One worker and no retries: the files share the rate limits of the backend, and a flaky test
  // must show itself.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env['CI'],
  // A sign-in may have to wait for the login limit of the backend (up to a minute).
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]],
  // Traces hold request headers with tokens: both folders are ignored and never shared.
  outputDir: '../test-results',
  use: {
    baseURL,
    locale: 'uk-UA',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `npx ng serve --port ${port} --proxy-config e2e/proxy.e2e.conf.mjs`,
    cwd: '..',
    url: baseURL,
    // A server started for something else may proxy to another backend.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
