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
  await expect(page.getByText('Finished')).toBeVisible();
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

  await expect(page.getByText('Finished')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeEnabled();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(hud).toBeHidden();
});

test('finished summary lists both flows without covering the page', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'webkit-iphone',
    'Phone summary coverage runs on the webkit-iphone project',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  const report = await page.evaluate(async () => {
    return window.fannyExample!.runAll();
  });

  expect(report.results).toHaveLength(2);
  expect(report.results[0]!.status).toBe('pass');
  expect(report.results[0]!.flow.name).toBe('Sign in and open a note');
  expect(report.results[0]!.steps).toHaveLength(7);
  expect(report.results[0]!.steps.every((s) => s.outcome === 'success')).toBe(
    true,
  );
  expect(report.results[1]!.status).toBe('pass');
  expect(report.results[1]!.flow.name).toBe(
    'Continue after a miss, then clean up',
  );

  const hud = page.locator('[data-fanny-hud]');
  await expect(page.getByText('Finished')).toBeVisible();
  await expect(page.getByText('2 flows')).toBeVisible();
  await expect(hud).not.toContainText('ui.enterText');

  await page.getByRole('button', { name: 'Details' }).tap();
  await expect(hud).toContainText('pass · Sign in and open a note');
  await expect(hud).toContainText(
    'pass · Continue after a miss, then clean up',
  );

  const layout = await page.evaluate(() => {
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const panel = host.shadowRoot!.querySelector('.panel') as HTMLElement;
    const heading = document.querySelector('h1') as HTMLElement;
    const panelRect = panel.getBoundingClientRect();
    const headRect = heading.getBoundingClientRect();
    const overlap = !(
      panelRect.right < headRect.left ||
      panelRect.left > headRect.right ||
      panelRect.bottom < headRect.top ||
      panelRect.top > headRect.bottom
    );
    return {
      paddingTop: getComputedStyle(document.documentElement).paddingTop,
      panelBottom: panelRect.bottom,
      headTop: headRect.top,
      overlap,
    };
  });
  expect(Number.parseFloat(layout.paddingTop)).toBeGreaterThan(0);
  expect(layout.headTop).toBeGreaterThanOrEqual(layout.panelBottom - 1);
  expect(layout.overlap).toBe(false);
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

  await expect(page.getByText('Finished')).toBeVisible();
});

test('demo pace shows intermediate steps before Finished', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium' &&
      testInfo.project.name !== 'webkit-iphone',
    'Pace coverage runs on Chromium and WebKit iPhone',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => window.fannyExample!.setPace('demo'));
  const pending = page.evaluate(() => window.fannyExample!.runAll());

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Demo' })).toBeVisible();
  await expect(page.getByText('ui.enterText')).toBeVisible();
  await expect(page.getByText('Finished')).toHaveCount(0);
  await expect(page.locator('[data-fanny-narration]')).toContainText(
    'Enter the email',
  );

  const report = await pending;
  expect(report.results).toHaveLength(2);
  expect(report.results[0]!.status).toBe('pass');
  await expect(page.getByText('Finished')).toBeVisible();
});
