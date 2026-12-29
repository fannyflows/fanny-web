import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { loadCatalog } from '../dist/index.js';
import { runFannyCatalog, runFannyFlow } from '../dist/playwright/index.js';

const flowsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../examples/vanilla/flows/dev_flows',
);

function fieldDeskCatalog() {
  const flows = [];
  for (const name of readdirSync(flowsDir).sort()) {
    if (!name.endsWith('.json')) continue;
    const catalog = loadCatalog(
      JSON.parse(readFileSync(join(flowsDir, name), 'utf8')),
    ).catalog;
    flows.push(...catalog.flows);
  }
  return loadCatalog({ flows }).catalog;
}

test('runs Field desk smoke through the Playwright adapter', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium' &&
      testInfo.project.name !== 'webkit-iphone',
    'Adapter smoke runs on Chromium and WebKit iPhone',
  );

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyPlaywrightHost));

  const catalog = fieldDeskCatalog();
  const run = await runFannyFlow(page, 'smoke', { catalog, pace: 'fast' });

  expect(run.result.status).toBe('pass');
  expect(run.report.format).toBe('fanny-web-report');
  expect(run.report.runs[0]?.flowId).toBe('smoke');
  expect(run.junit).toContain('<testsuite');
  expect(run.junit).toContain('smoke');
  expect(JSON.stringify(run.result.steps)).not.toContain('field-note');
  await expect(page.locator('[data-fanny-hud]')).toHaveCount(0);
});

test('runs the Field desk catalog through the Playwright adapter', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'Full Field desk catalog runs on Chromium',
  );
  test.setTimeout(180_000);

  await page.goto('/?fanny=1');
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyPlaywrightHost));

  const catalog = fieldDeskCatalog();
  const run = await runFannyCatalog(page, catalog, { pace: 'fast' });
  const failed = run.results.filter((result) => result.status !== 'pass');

  expect(
    failed,
    failed.map((result) => result.error ?? result.flow.id).join('\n'),
  ).toEqual([]);
  expect(run.results.length).toBeGreaterThan(1);
  expect(run.report.runs).toHaveLength(run.results.length);
  expect(run.junit).toContain('<testsuites');

  const tour = run.results.find((result) => result.flow.id === 'guided_tour');
  expect(tour?.status).toBe('pass');
  const shots =
    tour?.steps.filter((step) => step.action === 'ui.screenshot') ?? [];
  expect(shots.length).toBeGreaterThan(0);
  for (const shot of shots) {
    expect(Number(shot.result.bytes)).toBeGreaterThan(0);
  }
});

declare global {
  interface Window {
    fannyPlaywrightHost?: unknown;
  }
}
