import { expect, test } from '@playwright/test';

test('Field desk fills the viewport from the top', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium' &&
      testInfo.project.name !== 'webkit-iphone',
    'Fullscreen coverage runs on Chromium and WebKit iPhone',
  );

  await page.goto('/');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await expect(page.getByTestId('demo-intro')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Fanny Web demo' }),
  ).toHaveCount(0);

  const onLoad = await page.evaluate(() => {
    const app = document.getElementById('app');
    const ahead = [...document.body.children].filter((el) => {
      if (el === app) return false;
      if (el.tagName === 'NOSCRIPT') return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
      if (style.position === 'fixed' || style.position === 'absolute') {
        return false;
      }
      return el.getBoundingClientRect().height > 0;
    });
    return {
      firstContentId: (
        [...document.body.children].find((el) => el.tagName !== 'NOSCRIPT') as
          HTMLElement | undefined
      )?.id,
      aheadTags: ahead.map((el) => el.tagName.toLowerCase()),
      introCount: document.querySelectorAll('[data-testid="demo-intro"]')
        .length,
    };
  });

  expect(onLoad.introCount).toBe(0);
  expect(onLoad.firstContentId).toBe('app');
  expect(onLoad.aheadTags).toEqual([]);

  await page.getByTestId('demoStartDismiss').click();
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.locator('#app .appbar')).toBeVisible();

  const appBarTop = await page
    .locator('#app .appbar')
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(appBarTop).toBeLessThanOrEqual(1);
});
