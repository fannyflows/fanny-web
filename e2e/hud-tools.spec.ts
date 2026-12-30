import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page): Promise<void> {
  await page.goto('/?fanny=1');
  if (await page.getByTestId('demoStartDismiss').count()) {
    await page.getByTestId('demoStartDismiss').click();
  }
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.getByTestId('navDashboard')).toBeVisible();
}

async function openToolsDuringSmoke(page: Page) {
  await page.waitForFunction(() => window.fannyExample);
  await page.evaluate(() => {
    window.fannyExample!.setPace('follow');
    window.fannyExample!.pause();
  });
  const pending = page.evaluate(() => window.fannyExample!.runFlow('smoke'));
  const hud = page.locator('[data-fanny-hud]');
  await expect(hud).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Tools' }).click();
  const tools = hud.locator('[data-hud-tools-panel]');
  await expect(tools).toBeVisible();
  return { hud, tools, pending };
}

function clickHudTool(page: Page, selector: string): Promise<void> {
  return page.evaluate((sel) => {
    document
      .querySelector('[data-fanny-hud]')!
      .shadowRoot!.querySelector<HTMLButtonElement>(sel)!
      .click();
  }, selector);
}

test('Tools popover matches Flutter on phone', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'webkit-iphone' &&
      testInfo.project.name !== 'chromium',
    'phone coverage',
  );
  if (testInfo.project.name === 'chromium') {
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await signIn(page);
  const { hud, tools, pending } = await openToolsDuringSmoke(page);
  await expect(tools.getByText('Inspect finders')).toBeVisible();
  await expect(tools.getByText('Accessibility X-Ray')).toBeVisible();
  await expect(tools.getByText('Pace')).toBeVisible();
  await expect(tools.getByText(/Ghost finger/)).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('tools-popover-phone.png'),
    fullPage: false,
  });

  await clickHudTool(page, '[data-hud-inspect-toggle]');
  await expect(
    page.locator('[data-fanny-tool-chrome="inspect"]'),
  ).toBeVisible();
  const breakBtn = page.getByTestId('breakTheAppButton');
  const box = await breakBtn.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page.locator('[data-finder-inspector-panel]')).toContainText(
    /Finder candidates|No finder/,
  );
  await page.screenshot({
    path: testInfo.outputPath('inspect-phone.png'),
    fullPage: false,
  });
  await page.getByRole('button', { name: 'Exit Inspect' }).click();

  await page.getByRole('button', { name: 'Tools' }).click();
  await clickHudTool(page, '[data-hud-a11y-toggle]');
  await expect(
    page.locator('[data-fanny-tool-chrome="a11y-xray"]'),
  ).toBeVisible();
  await expect(page.locator('[data-a11y-xray-panel]')).toBeVisible();
  await expect(page.locator('[data-a11y-xray-panel]')).not.toContainText(
    'Touch Inspect finders',
  );
  await page.screenshot({
    path: testInfo.outputPath('xray-phone.png'),
    fullPage: false,
  });
  await page.getByRole('button', { name: 'Close X-Ray' }).click();

  await page.getByRole('button', { name: 'Stop' }).click();
  await pending.catch(() => undefined);
  await expect(hud).toBeVisible();
});

test('Tools popover works on desktop', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'desktop chromium only');
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  const { tools, pending } = await openToolsDuringSmoke(page);
  await expect(tools.getByText('Inspect finders')).toBeVisible();
  await expect(tools.locator('[data-pace="follow"]')).toBeVisible();
  await expect(tools.locator('[data-ghost="on"]')).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('tools-popover-desktop.png'),
    fullPage: false,
  });
  await page.getByRole('button', { name: 'Stop' }).click();
  await pending.catch(() => undefined);
});
