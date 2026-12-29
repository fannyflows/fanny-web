import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet-portrait', width: 820, height: 1180 },
  { name: 'tablet-landscape', width: 1180, height: 820 },
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'desktop-wide', width: 1440, height: 900 },
] as const;

async function signIn(page: Page): Promise<void> {
  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.getByTestId('navDashboard')).toBeVisible();
}

for (const viewport of VIEWPORTS) {
  test(`Field desk parity at ${viewport.name}`, async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'Parity viewports run on Chromium',
    );
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto('/?fanny=1');
    await expect(page.getByTestId('emailField')).toBeVisible();

    const login = await page.evaluate(() => {
      const password = document
        .querySelector('[data-testid="passwordField"]')!
        .getBoundingClientRect();
      const signIn = document
        .querySelector('[data-testid="signInButton"]')!
        .getBoundingClientRect();
      const card = document
        .querySelector('[data-testid="demoStartCard"]')!
        .getBoundingClientRect();
      return {
        passwordBottom: password.bottom,
        signInBottom: signIn.bottom,
        cardTop: card.top,
      };
    });
    expect(login.passwordBottom).toBeLessThanOrEqual(login.cardTop + 1);
    expect(login.signInBottom).toBeLessThanOrEqual(login.cardTop + 1);

    await page.getByTestId('demoStartAllFlows').click();
    const runner = page.locator('[data-fanny-runner]');
    await expect(runner).toBeVisible();
    await expect(runner.getByText('Fanny', { exact: true })).toBeVisible();
    await expect(runner.locator('[data-runner-run-all]')).toContainText(
      'Run All',
    );
    await runner.locator('[data-runner-back]').click();

    await page.goto('/?fanny=1');
    await signIn(page);

    const navIcon = page.getByTestId('navDashboard').locator('svg');
    await expect(navIcon).toBeVisible();
    await expect(page.getByTestId('navBoard').locator('svg')).toBeVisible();
    await expect(page.getByTestId('flowsButton')).toBeVisible();

    await page.getByTestId('flowsButton').click();
    await expect(page.locator('[data-fanny-runner]')).toBeVisible();
    await page
      .locator('[data-fanny-runner]')
      .locator('[data-runner-back]')
      .click();

    await page.getByTestId('todayRow_pump').click();
    await expect(page.getByTestId('jobTitle')).toBeVisible();
    await page
      .locator('.shell.detail')
      .evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished)),
      );
    const job = await page.evaluate(() => {
      const title = document
        .querySelector('[data-testid="jobTitle"]')!
        .getBoundingClientRect();
      const star = document
        .querySelector('[data-testid="starButton"]')!
        .getBoundingClientRect();
      return {
        titleRight: title.right,
        starRight: star.right,
        width: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    expect(job.titleRight).toBeLessThanOrEqual(job.width + 1);
    expect(job.starRight).toBeLessThanOrEqual(job.width + 1);
    expect(job.scrollWidth).toBeLessThanOrEqual(job.width + 2);
  });
}
