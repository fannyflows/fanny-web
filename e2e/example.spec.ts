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
  await expect(
    page.getByRole('button', { name: 'Step', exact: true }),
  ).toBeVisible();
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

  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await page.getByRole('button', { name: 'Step', exact: true }).click();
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
    const shell = host.shadowRoot!.querySelector('.shell') as HTMLElement;
    const run = document.querySelector(
      '[data-testid="run-flows"]',
    ) as HTMLElement;
    const shellRect = shell.getBoundingClientRect();
    const runRect = run.getBoundingClientRect();
    const overlap = !(
      shellRect.right < runRect.left ||
      shellRect.left > runRect.right ||
      shellRect.bottom < runRect.top ||
      shellRect.top > runRect.bottom
    );
    return {
      top: host.style.getPropertyValue('top'),
      bottom: host.style.getPropertyValue('bottom'),
      right: host.style.getPropertyValue('right'),
      width: host.getBoundingClientRect().width,
      overlap,
      hasGrip: Boolean(host.shadowRoot!.querySelector('[data-hud-grip]')),
      hasBar: Boolean(host.shadowRoot!.querySelector('.bar')),
      paddingBottom: getComputedStyle(document.documentElement).paddingBottom,
      narrationDisplay: (
        document.querySelector('[data-fanny-narration]') as HTMLElement
      ).style.getPropertyValue('display'),
    };
  });
  expect(layout.top).toBe('auto');
  expect(layout.bottom.length).toBeGreaterThan(0);
  expect(layout.right.length).toBeGreaterThan(0);
  expect(layout.width).toBeLessThanOrEqual(280 + 1);
  expect(layout.overlap).toBe(false);
  expect(layout.hasGrip).toBe(true);
  expect(layout.hasBar).toBe(true);
  expect(Number.parseFloat(layout.paddingBottom)).toBeGreaterThan(0);
  expect(layout.narrationDisplay).toBe('none');

  await page.getByRole('button', { name: 'Step', exact: true }).tap();
  await expect(hud).toContainText('✓');
  await expect(hud).toContainText('Email');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeEnabled();
  await page.getByRole('button', { name: 'Stop' }).tap();

  const report = await pending;
  expect(report.results).toHaveLength(1);
  expect(report.results[0]!.status).toBe('cancelled');

  await expect(hud).toContainText('Finished');
  const close = hud.locator('[data-hud-close]');
  await expect(close).toBeVisible();
  await close.tap();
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
  await expect(hud).toContainText('2 flows');
  await expect(hud).not.toContainText('ui.enterText');

  await page.getByRole('button', { name: 'Details' }).tap();
  await expect(hud).toContainText('pass · Sign in and open a note');
  await expect(hud).toContainText(
    'pass · Continue after a miss, then clean up',
  );

  const layout = await page.evaluate(() => {
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const shell = host.shadowRoot!.querySelector('.shell') as HTMLElement;
    const heading = document.querySelector('h1') as HTMLElement;
    const shellRect = shell.getBoundingClientRect();
    const headRect = heading.getBoundingClientRect();
    const overlap = !(
      shellRect.right < headRect.left ||
      shellRect.left > headRect.right ||
      shellRect.bottom < headRect.top ||
      shellRect.top > headRect.bottom
    );
    return {
      paddingBottom: getComputedStyle(document.documentElement).paddingBottom,
      shellTop: shellRect.top,
      headBottom: headRect.bottom,
      viewportH: window.innerHeight,
      overlap,
    };
  });
  expect(Number.parseFloat(layout.paddingBottom)).toBeGreaterThan(0);
  expect(layout.shellTop).toBeGreaterThan(layout.headBottom - 1);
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

test('expanded steps and tools keep the HUD bar on the visual viewport', async ({
  page,
}, testInfo) => {
  const phone =
    testInfo.project.name === 'webkit-iphone' ||
    testInfo.project.name === 'chromium';
  test.skip(!phone, 'HUD expand coverage runs on WebKit iPhone and Chromium');
  if (testInfo.project.name === 'chromium') {
    await page.setViewportSize({ width: 390, height: 664 });
  }

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('run-flows')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => {
    window.fannyExample!.setPace('fast');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runAll());

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();

  const measure = () =>
    page.evaluate(() => {
      const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
      const root = host.shadowRoot!;
      const bar = root.querySelector('.bar') as HTMLElement;
      const steps = root.querySelector('[data-hud-steps-panel]') as HTMLElement;
      const tools = root.querySelector('[data-hud-tools-panel]') as HTMLElement;
      const vv = window.visualViewport;
      const barRect = bar.getBoundingClientRect();
      const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      return {
        barBottom: barRect.bottom,
        stepsTop: steps.hidden ? null : steps.getBoundingClientRect().top,
        toolsTop: tools.hidden ? null : tools.getBoundingClientRect().top,
        visibleBottom,
        hostBottom: host.style.getPropertyValue('bottom'),
      };
    });

  const collapsed = await measure();
  expect(collapsed.barBottom).toBeLessThanOrEqual(collapsed.visibleBottom + 1);
  expect(collapsed.hostBottom).toContain('safe-area-inset-bottom');

  await page.getByRole('button', { name: 'Toggle list' }).click();
  await expect(hud.locator('[data-hud-steps-panel]')).toBeVisible();
  const stepsOpen = await measure();
  expect(stepsOpen.barBottom).toBeLessThanOrEqual(stepsOpen.visibleBottom + 1);
  expect(Math.abs(stepsOpen.barBottom - collapsed.barBottom)).toBeLessThan(1.5);
  expect(stepsOpen.stepsTop).not.toBeNull();
  expect(stepsOpen.stepsTop!).toBeGreaterThanOrEqual(0);

  await page.getByRole('button', { name: 'Tools' }).click();
  await expect(hud.locator('[data-hud-tools-panel]')).toBeVisible();
  const toolsOpen = await measure();
  expect(toolsOpen.barBottom).toBeLessThanOrEqual(toolsOpen.visibleBottom + 1);
  expect(Math.abs(toolsOpen.barBottom - collapsed.barBottom)).toBeLessThan(1.5);
  expect(toolsOpen.toolsTop).not.toBeNull();
  expect(toolsOpen.toolsTop!).toBeGreaterThanOrEqual(0);

  await page.getByRole('button', { name: 'Stop' }).click();
  await pending;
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

  await page.evaluate(() => {
    window.fannyExample!.setPace('demo');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runAll());

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await page.getByRole('button', { name: 'Tools' }).click();
  await expect(page.getByRole('button', { name: 'Demo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Follow' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fast' })).toBeVisible();
  const structure = await page.evaluate(() => {
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const root = host.shadowRoot!;
    return {
      grip: Boolean(root.querySelector('[data-hud-grip]')),
      tools: Boolean(root.querySelector('[data-hud-tools]')),
      steps: Boolean(root.querySelector('[data-hud-steps-panel]')),
      opacity: getComputedStyle(root.querySelector('.bar') as HTMLElement)
        .backgroundColor,
    };
  });
  expect(structure.grip).toBe(true);
  expect(structure.tools).toBe(true);
  expect(structure.steps).toBe(true);
  // Painted surface alpha (denser than Flutter's 0.62 config so the bar
  // reads near-black on a light host page).
  expect(structure.opacity).toMatch(/rgba\(26,\s*26,\s*26,\s*0\.92/);
  // Close Tools so the steps panel can show; stay paused on the first step.
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('button', { name: 'Toggle list' }).click();
  await expect(hud).toContainText('Email');
  await expect(page.getByText('Finished')).toHaveCount(0);
  await expect(page.locator('[data-fanny-narration]')).toContainText(
    'Enter the email',
  );

  await page.getByRole('button', { name: 'Resume' }).click();
  const report = await pending;
  expect(report.results).toHaveLength(2);
  expect(report.results[0]!.status).toBe('pass');
  await expect(page.getByText('Finished')).toBeVisible();
});
