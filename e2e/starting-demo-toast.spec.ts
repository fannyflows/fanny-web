import { expect, test } from '@playwright/test';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

for (const viewport of [
  { name: 'phone', size: PHONE },
  { name: 'desktop', size: DESKTOP },
] as const) {
  test(`Starting demo toast hides when the HUD mounts (${viewport.name})`, async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'Toast hide coverage runs on Chromium viewports',
    );
    await page.setViewportSize(viewport.size);
    await page.goto('/?fanny=1');
    await expect(page.getByTestId('emailField')).toBeVisible();
    await page.waitForFunction(() => Boolean(window.fannyExample));

    await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(0);
    await page.getByTestId('demoStartWatch').click();

    await expect(page.getByTestId('demoLaunchBusy')).toBeVisible();
    await expect(page.getByTestId('demoLaunchBusy')).toContainText(
      'Starting demo…',
    );
    await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(1);

    const hud = page.locator('[data-fanny-hud]');
    await expect(hud).toBeVisible({ timeout: 15_000 });
    // Flutter clears the pill as soon as the launcher is active (HUD mounted).
    await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(0, {
      timeout: 5_000,
    });

    await page.getByRole('button', { name: 'Stop' }).click();
    // Watch Fanny work is a Run All batch. Flutter returns to the runner
    // and shows the summary; the HUD comes down with that handoff.
    await expect(
      page.getByRole('heading', { name: 'Run All summary' }),
    ).toBeVisible();
    await expect(page.locator('[data-fanny-hud]')).toHaveJSProperty(
      'hidden',
      true,
    );
    await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(0);
  });
}

test('Starting demo toast is a single pill', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Stack coverage runs on Chromium',
  );
  await page.setViewportSize(PHONE);
  await page.goto('/?fanny=1');
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.getByTestId('demoStartWatch').click();
  await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(1);
  await page.locator('[data-fanny-hud]').waitFor({ state: 'visible' });
  await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(0);
});
