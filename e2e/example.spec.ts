import { expect, test } from '@playwright/test';

test('does not expose Fanny when the flag is off', async ({ page }) => {
  await page.goto('/?fanny=0');
  await expect(page.getByTestId('login-form')).toBeVisible();
  await expect(page.getByTestId('run-flows')).toHaveCount(0);
  const exposed = await page.evaluate(() => window.fannyExample);
  expect(exposed).toBeUndefined();
});

test('runs the sample flows in Chromium', async ({ page }) => {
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
