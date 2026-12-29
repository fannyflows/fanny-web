import { expect, test } from '@playwright/test';

test('bottom nav stays on the window bottom and the body does not scroll', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'webkit-iphone',
    'iOS bottom-nav anchor runs on WebKit iPhone',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?fanny=0');
  await page.getByTestId('emailField').fill('ada@field.test');
  await page.getByTestId('passwordField').fill('field-note');
  await page.getByTestId('signInButton').click();
  await expect(page.locator('.bottom')).toBeVisible();

  const metrics = await page.evaluate(() => {
    const nav = document.querySelector('.bottom');
    const shellBody = document.querySelector('.shell-body');
    window.scrollTo(0, 240);
    return {
      navBottom: nav?.getBoundingClientRect().bottom ?? null,
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      bodyScrollTop: document.body.scrollTop,
      docScrollTop: document.documentElement.scrollTop,
      bodyScrolls:
        document.body.scrollHeight > document.body.clientHeight ||
        document.documentElement.scrollHeight > window.innerHeight,
      shellBodyCanScroll: shellBody
        ? shellBody.scrollHeight > shellBody.clientHeight
        : false,
    };
  });

  expect(metrics.navBottom).toBe(metrics.innerHeight);
  expect(metrics.scrollY).toBe(0);
  expect(metrics.bodyScrollTop).toBe(0);
  expect(metrics.docScrollTop).toBe(0);
  expect(metrics.bodyScrolls).toBe(false);

  const shellBodyScroll = await page.locator('.shell-body').evaluate((el) => {
    el.scrollTop = 80;
    return el.scrollTop;
  });
  expect(metrics.shellBodyCanScroll).toBe(true);
  expect(shellBodyScroll).toBeGreaterThan(0);
});
