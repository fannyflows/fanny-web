import { defineConfig, devices } from '@playwright/test';

const demoPreview = Boolean(process.env.FANNY_DEMO_PREVIEW);

export default defineConfig({
  testDir: './e2e',
  testMatch: demoPreview ? /demo-fullscreen\.spec\.ts/ : undefined,
  testIgnore: demoPreview ? undefined : /demo-fullscreen\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  use: {
    baseURL: demoPreview ? 'http://127.0.0.1:4174' : 'http://127.0.0.1:4173',
    headless: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
    {
      name: 'webkit-iphone',
      use: {
        ...devices['iPhone 13'],
        browserName: 'webkit',
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: demoPreview
    ? {
        command:
          'npx vite preview --config examples/vanilla/vite.config.ts --mode demo --host 127.0.0.1 --port 4174',
        url: 'http://127.0.0.1:4174/',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : {
        command: 'npm run example:dev',
        url: 'http://127.0.0.1:4173/?fanny=0',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
