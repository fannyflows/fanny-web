import { expect, test, type Page } from '@playwright/test';

const NAV = [
  'navDashboard',
  'navBoard',
  'navSchedule',
  'navInbox',
  'navSettings',
] as const;

async function signIn(page: Page): Promise<void> {
  await page.goto('/?fanny=1');
  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.getByTestId('navDashboard')).toBeVisible();
}

async function expectNavIconsPainted(page: Page): Promise<void> {
  for (const key of NAV) {
    const svg = page.getByTestId(key).locator('svg');
    await expect(svg).toHaveCount(1);
    const box = await svg.evaluate((el) => {
      const svgBox = el.getBoundingClientRect();
      const path = el.querySelector('path');
      const pathBox = path?.getBoundingClientRect();
      return {
        svgWidth: svgBox.width,
        svgHeight: svgBox.height,
        pathWidth: pathBox?.width ?? 0,
        pathHeight: pathBox?.height ?? 0,
      };
    });
    expect(box.svgWidth, `${key} svg width`).toBeGreaterThan(0);
    expect(box.svgHeight, `${key} svg height`).toBeGreaterThan(0);
    // A 24-unit path inside the 960 viewBox paints under 1px and looks blank.
    expect(box.pathWidth, `${key} path width`).toBeGreaterThan(8);
    expect(box.pathHeight, `${key} path height`).toBeGreaterThan(8);
  }
}

test('nav icons paint at phone and desktop sizes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.locator('nav.bottom')).toBeVisible();
  await expectNavIconsPainted(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('nav.rail')).toBeVisible();
  await expectNavIconsPainted(page);
});
