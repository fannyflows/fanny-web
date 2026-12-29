import { expect, test } from '@playwright/test';

test('does not expose Fanny when the flag is off', async ({ page }) => {
  await page.goto('/?fanny=0');
  await expect(page.getByTestId('login-form')).toBeVisible();
  await expect(page.getByTestId('run-flows')).toHaveCount(0);
  await expect(page.locator('[data-fanny-hud]')).toHaveCount(0);
  const exposed = await page.evaluate(() => window.fannyExample);
  expect(exposed).toBeUndefined();
});

test('shows the HUD only while sample flows run', async ({ page }) => {
  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => window.fannyExample!.pause());
  const pending = page.evaluate(() => window.fannyExample!.runAll());

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByText('Sign in and open a note')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Step' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();

  const colors = await page.evaluate(() => {
    const hostButton = document.querySelector(
      '[data-testid="sign-in"]',
    ) as HTMLElement;
    const hudHost = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const hudButton = hudHost.shadowRoot!.querySelector(
      '[data-hud-pause]',
    ) as HTMLElement;
    return {
      host: getComputedStyle(hostButton).color,
      hud: getComputedStyle(hudButton).color,
    };
  });
  expect(colors.hud).not.toBe(colors.host);

  await page.getByRole('button', { name: 'Step' }).click();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(hud).toContainText('***');
  await expect(hud).not.toContainText('secret-pass');

  await page.getByRole('button', { name: 'Resume' }).click();
  const report = await pending;
  expect(report.results).toHaveLength(2);
  expect(report.results[0]!.status).toBe('pass');
});

test('Pause, Step, and Stop finish the run on a phone viewport', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'webkit-iphone',
    'Phone touch coverage runs on the webkit-iphone project',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => window.fannyExample!.pause());
  const pending = page.evaluate(() => window.fannyExample!.runAll());

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeEnabled();

  const layout = await page.evaluate(() => {
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const panel = host.shadowRoot!.querySelector('.panel') as HTMLElement;
    const run = document.querySelector(
      '[data-testid="run-flows"]',
    ) as HTMLElement;
    const panelRect = panel.getBoundingClientRect();
    const runRect = run.getBoundingClientRect();
    const overlap = !(
      panelRect.right < runRect.left ||
      panelRect.left > runRect.right ||
      panelRect.bottom < runRect.top ||
      panelRect.top > runRect.bottom
    );
    return {
      top: host.style.getPropertyValue('top'),
      bottom: host.style.getPropertyValue('bottom'),
      overlap,
    };
  });
  expect(layout.bottom).toBe('auto');
  expect(layout.top.length).toBeGreaterThan(0);
  expect(layout.overlap).toBe(false);

  await page.getByRole('button', { name: 'Step' }).tap();
  await expect(hud).toContainText('success');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeEnabled();
  await page.getByRole('button', { name: 'Stop' }).tap();

  const report = await pending;
  expect(report.results).toHaveLength(1);
  expect(report.results[0]!.status).toBe('cancelled');

  await expect(page.getByRole('button', { name: 'Close' })).toBeEnabled();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(hud).toBeHidden();
});

test('runs the sample flows', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Full sample run is covered on Chromium',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  const report = await page.evaluate(async () => {
    return window.fannyExample!.runAll();
  });

  expect(report.results).toHaveLength(2);

  const login = report.results[0]!;
  expect(login.status).toBe('pass');
  expect(login.steps.map((s) => s.outcome)).toEqual([
    'success',
    'success',
    'success',
    'success',
    'success',
    'success',
    'success',
  ]);
  const passwordStep = login.steps.find((s) => s.stepId === 'password')!;
  expect(passwordStep.result.text).toBe('***');
  expect(passwordStep.resolvedParams.text).toBe('***');
  expect(JSON.stringify(login.steps)).not.toContain('secret-pass');
  expect(JSON.stringify(login.vars)).not.toContain('secret-pass');
  expect(login.vars.greeting).toContain('reader@example.com');

  const soft = report.results[1]!;
  expect(soft.status).toBe('pass');
  expect(soft.steps.map((s) => s.outcome)).toEqual([
    'failed',
    'success',
    'success',
  ]);
});
