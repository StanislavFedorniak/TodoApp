import { defineConfig, devices } from '@playwright/test';
import { API_URL, UI_URL } from './e2e/urls';

const isCI = !!process.env['CI'];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: UI_URL,
    trace: 'retain-on-failure',
    // Uses the installed Chrome instead of a downloaded browser build.
    ...devices['Desktop Chrome'],
    channel: 'chrome'
  },
  webServer: [
    {
      command: 'dotnet run --project ../TodoApp.API --launch-profile http',
      // Any protected endpoint works as a readiness probe: Playwright treats 401 as "up".
      url: `${API_URL}/api/category`,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe'
    },
    {
      command: 'npm start',
      url: UI_URL,
      reuseExistingServer: !isCI,
      timeout: 120_000
    }
  ]
});
