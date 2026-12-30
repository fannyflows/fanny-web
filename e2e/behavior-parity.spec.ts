import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page): Promise<void> {
  if (await page.getByTestId('demoStartDismiss').count()) {
    await page.getByTestId('demoStartDismiss').click();
  }
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.getByTestId('navDashboard')).toBeVisible();
}

test('demo waits on the starter card and does not auto-start', async ({
  page,
}) => {
  await page.goto('/?fanny=1');
  await expect(page.getByTestId('demoStartCard')).toBeVisible();
  await expect(page.getByTestId('demoLaunchBusy')).toHaveCount(0);
  await expect(page.getByTestId('emailField')).toBeVisible();
});

test('reload drops sign-in, theme stays the dark default, language stays English', async ({
  page,
}) => {
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('navSettings').click();
  await page.getByTestId('darkModeSwitch').click();
  await page.getByTestId('localeSpanish').click();
  await page.reload();
  await expect(page.getByTestId('emailField')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('browser Back leaves job, site, and the runner', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.locator('.job-row').first().click();
  await expect(page.locator('.shell.detail')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('navDashboard')).toBeVisible();

  await page.getByTestId('navBoard').click();
  await page.getByTestId('siteButton').click();
  await expect(page.locator('.shell.detail')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('navBoard')).toBeVisible();

  await page.getByTestId('flowsButton').click();
  await expect(page.locator('[data-fanny-runner]')).toHaveJSProperty(
    'hidden',
    false,
  );
  await page.goBack();
  await expect(page.locator('[data-fanny-runner]')).toHaveJSProperty(
    'hidden',
    true,
  );
  await expect(page.getByTestId('navBoard')).toBeVisible();
});

test('Record opens the recorder and captures a tap', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('flowsButton').click();
  await page
    .locator('[data-fanny-runner]')
    .locator('[data-runner-record]')
    .click();
  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toHaveJSProperty('hidden', false);
  await expect(hud.locator('[data-hud-record]')).toHaveText('Stop recording');
  await page.getByTestId('navBoard').click();
  await expect(hud.locator('[data-hud-json]')).toHaveValue(/navBoard|Board/);
});

test('login Enter moves from email to password and a viewport resize keeps focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?fanny=1');
  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').click();
  await page.getByTestId('emailField').press('Enter');
  await expect(page.getByTestId('passwordField')).toBeFocused();
  await page.evaluate(() => {
    window.visualViewport?.dispatchEvent(new Event('resize'));
  });
  await expect(page.getByTestId('passwordField')).toBeFocused();
});

test('inbox swipe archives a row and the badge count drops', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('navInbox').click();
  await expect(page.getByTestId('inboxCount')).toHaveText('4');
  const row = page.locator('.inbox-row').first();
  const box = await row.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + box!.width - 12, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + 12, box!.y + box!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('inboxCount')).toHaveText('3');
  await expect(page.getByTestId('navInbox')).toContainText('3');
});

test('reload restores the host catalog default', async ({ page }) => {
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('navSettings').click();
  await page.getByTestId('hostCatalogSwitch').uncheck();
  await expect(page.getByTestId('hostCatalogSwitch')).not.toBeChecked();
  await page.reload();
  await signIn(page);
  await page.getByTestId('navSettings').click();
  await expect(page.getByTestId('hostCatalogSwitch')).toBeChecked();
});

test('Schedule Enter moves to the reference and books the visit', async ({
  page,
}) => {
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('navSchedule').click();
  await page.getByTestId('day_1').click();
  await page.getByTestId('visitDateField').press('Enter');
  await expect(page.getByTestId('visitRefField')).toBeFocused();
  await page.getByTestId('visitRefField').fill('FD-22');
  await page.getByTestId('visitRefField').press('Enter');
  await expect(page.getByTestId('visitLabel')).toContainText('FD-22');
});

test('a long-press drag moves a board job into Done', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fanny=1');
  await signIn(page);
  await page.getByTestId('navBoard').click();
  const row = page.locator('[data-testid="laneOpen"] .job-row').first();
  const lane = page.getByTestId('laneDone');
  const from = await row.boundingBox();
  const to = await lane.boundingBox();
  expect(from && to).toBeTruthy();
  await page.mouse.move(from!.x + 20, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(320);
  await expect(page.locator('.drag-ghost')).toBeVisible();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('laneDone').locator('.job-row')).toHaveCount(1);
});

test('a failed run keeps the HUD and names the failed step', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fanny=1');
  await page.waitForFunction(() => window.fannyExample);
  await page.evaluate(() => window.fannyExample?.setPace('fast'));
  const pending = page.evaluate(() =>
    window.fannyExample!.runFlow('cucumber_failure_demo'),
  );
  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toHaveJSProperty('hidden', false);
  await expect(hud.getByRole('button', { name: 'Retry step' })).toBeVisible({
    timeout: 15000,
  });
  await expect(hud).toContainText(/Failed at \d+/);
  await expect(hud.getByRole('button', { name: 'View results' })).toBeVisible();
  await hud.getByRole('button', { name: 'More actions' }).click();
  await expect(hud.getByRole('button', { name: 'Continue' })).toBeVisible();
  await hud.locator('[data-hud-more-close]').click();
  const report = await pending;
  expect(report.results[0]!.status).toBe('fail');
  await expect(hud).toHaveJSProperty('hidden', true);
});

test('a passed Smoke run returns to the runner with a Passed result', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fanny=1');
  await page.waitForFunction(() => window.fannyExample);
  await page.evaluate(() => window.fannyExample?.setPace('fast'));
  await signIn(page);
  await page.getByTestId('flowsButton').click();
  const runner = page.locator('[data-fanny-runner]');
  await runner.locator('[data-flow="smoke"]').click();
  await runner.locator('[data-runner-run-one]').click();
  await expect(runner).toHaveJSProperty('hidden', false, { timeout: 20000 });
  await expect(
    runner.getByRole('heading', { name: 'Run All summary' }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await runner.getByRole('button', { name: 'Export Cucumber' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^fanny-run-all-\d{8}-\d{6}\.ndjson$/,
  );
  await runner.locator('[data-runner-summary-close]').click();
  await expect(runner.locator('[data-outcome="passed"] .n')).toHaveText('1');
  await expect(page.locator('[data-fanny-hud]')).toHaveJSProperty(
    'hidden',
    true,
  );
});
