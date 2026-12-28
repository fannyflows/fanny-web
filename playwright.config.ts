import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    headless: true,
  },
  webServer: {
    command: 'npm run example:dev',
    url: 'http://127.0.0.1:4173/?fanny=0',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
