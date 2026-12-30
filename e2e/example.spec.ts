import { expect, test } from '@playwright/test';

test('does not expose Fanny when the flag is off', async ({ page }) => {
  await page.goto('/?fanny=0');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await expect(page.getByTestId('demoStartCard')).toHaveCount(0);
  await expect(page.locator('[data-fanny-hud]')).toHaveCount(0);
  const exposed = await page.evaluate(() => window.fannyExample);
  expect(exposed).toBeUndefined();
});

test('opens Field desk in dark mode with Follow pace', async ({ page }) => {
  await page.goto('/?fanny=1');
  await expect(page.getByRole('heading', { name: 'Field desk' })).toBeVisible();
  await expect(page.getByTestId('demoStartWatch')).toBeVisible();
  await expect(page.getByTestId('demoStartBreak')).toBeVisible();
  await expect(page.getByText('ada@field.test / field-note')).toBeVisible();
  const theme = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  expect(theme).toBe('dark');
  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await page.getByTestId('navSettings').click();
  await expect(page.getByTestId('paceFollow')).not.toHaveClass(/secondary/);
  await expect(page.getByTestId('darkModeSwitch')).toBeChecked();
});

test('signs in and opens Settings lab switches', async ({ page }) => {
  await page.goto('/?fanny=1');
  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.getByTestId('flowsButton')).toBeVisible();
  await page.getByTestId('navSettings').click();
  await expect(page.getByTestId('darkModeSwitch')).toBeChecked();
  await expect(page.getByTestId('paceFollow')).toBeVisible();
  await expect(page.getByTestId('brokenLayoutSwitch')).toBeVisible();
  await expect(page.getByTestId('flakySyncSwitch')).toBeVisible();
  await expect(page.getByTestId('offlineSwitch')).toBeVisible();
  await expect(page.getByTestId('hostCatalogSwitch')).toBeChecked();
});

test('shows the HUD while a Field desk flow runs', async ({ page }) => {
  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => {
    window.fannyExample!.setPace('fast');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runFlow('smoke'));

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Step', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();

  await page.getByRole('button', { name: 'Resume' }).click();
  const report = await pending;
  expect(report.results[0]!.status).toBe('pass');
  await expect(page.getByText(/Passed \(\d+ steps\)/)).toBeVisible();
  expect(JSON.stringify(report.results[0]!.steps)).not.toContain('field-note');
});

test('Pause and Stop finish the run on a phone viewport', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'webkit-iphone',
    'Phone touch coverage runs on the webkit-iphone project',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => {
    // Follow keeps the run open long enough to tap Stop after Resume.
    // Fast can finish the host smoke flow before that tap.
    window.fannyExample!.setPace('follow');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runFlow('smoke'));

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeEnabled();

  const layout = await page.evaluate(() => {
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const shell = host.shadowRoot!.querySelector('.shell') as HTMLElement;
    const shellRect = shell.getBoundingClientRect();
    return {
      top: host.style.getPropertyValue('top'),
      bottom: host.style.getPropertyValue('bottom'),
      right: host.style.getPropertyValue('right'),
      width: host.getBoundingClientRect().width,
      hasGrip: Boolean(host.shadowRoot!.querySelector('[data-hud-grip]')),
      hasBar: Boolean(host.shadowRoot!.querySelector('.bar')),
      paddingBottom: getComputedStyle(document.documentElement).paddingBottom,
      narrationDisplay: (
        document.querySelector('[data-fanny-narration]') as HTMLElement
      ).style.getPropertyValue('display'),
      shellTop: shellRect.top,
    };
  });
  expect(layout.top).toBe('auto');
  expect(layout.bottom.length).toBeGreaterThan(0);
  expect(layout.right.length).toBeGreaterThan(0);
  expect(layout.width).toBeLessThanOrEqual(280 + 1);
  expect(layout.hasGrip).toBe(true);
  expect(layout.hasBar).toBe(true);
  expect(Number.parseFloat(layout.paddingBottom)).toBeGreaterThan(0);
  expect(layout.narrationDisplay).toBe('none');

  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).tap();

  const report = await pending;
  expect(report.results).toHaveLength(1);
  expect(report.results[0]!.status).toBe('cancelled');

  await expect(hud).toContainText('Cancelled');
  const close = hud.locator('[data-hud-close]');
  await expect(close).toBeVisible();
  await close.tap();
  await expect(hud).toBeHidden();
});

test('runs the Field desk guided tour with page screenshots', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium' &&
      testInfo.project.name !== 'webkit-iphone',
    'Guided tour coverage runs on Chromium and WebKit iPhone',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));
  await page.evaluate(() => window.fannyExample!.setPace('fast'));

  const report = await page.evaluate(async () => {
    return window.fannyExample!.runFlow('guided_tour');
  });

  expect(report.results).toHaveLength(1);
  expect(report.results[0]!.status).toBe('pass');
  const shots = report.results[0]!.steps.filter(
    (step) => step.action === 'ui.screenshot',
  );
  expect(shots.length).toBeGreaterThan(0);
  for (const shot of shots) {
    expect(shot.outcome).toBe('success');
    expect(Number(shot.result.bytes)).toBeGreaterThan(0);
  }
});

test('runs the Field desk smoke flow', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium' &&
      testInfo.project.name !== 'webkit-iphone',
    'Smoke coverage runs on Chromium and WebKit iPhone',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));
  await page.evaluate(() => window.fannyExample!.setPace('fast'));

  const report = await page.evaluate(async () => {
    return window.fannyExample!.runFlow('smoke');
  });

  expect(report.results).toHaveLength(1);
  expect(report.results[0]!.status).toBe('pass');
  const passwordStep = report.results[0]!.steps.find(
    (step) =>
      step.stepId.includes('password') || step.stepName === 'Enter password',
  );
  if (passwordStep) {
    expect(passwordStep.result.text).toBe('***');
  }
  expect(JSON.stringify(report.results[0]!.steps)).not.toContain('field-note');
  await expect(page.getByText(/Passed \(\d+ steps\)/)).toBeVisible();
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
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => {
    window.fannyExample!.setPace('fast');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runFlow('smoke'));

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
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyExample));

  await page.evaluate(() => {
    window.fannyExample!.setPace('demo');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() =>
    window.fannyExample!.runFlow('login_missing'),
  );

  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await page.getByRole('button', { name: 'Tools' }).click();
  await expect(
    page.getByRole('button', { name: 'Demo', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Follow', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Fast', exact: true }),
  ).toBeVisible();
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
  expect(structure.opacity).toMatch(/rgba\(26,\s*26,\s*26,\s*0\.92/);
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('button', { name: 'Toggle list' }).click();
  await expect(page.getByText(/Passed \(\d+ steps\)/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Resume' }).click();
  const report = await pending;
  expect(report.results[0]!.status).toBe('pass');
  await expect(page.getByText(/Passed \(\d+ steps\)/)).toBeVisible();
});
