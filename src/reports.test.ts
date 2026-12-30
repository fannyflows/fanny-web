import { describe, expect, it } from 'vitest';
import { loadCatalog } from './catalog.js';
import { exportToPlaywright } from './playwright-export.js';
import { toJsonReport, toJunitReport } from './reports.js';
import type { FlowRunResult } from './runner/types.js';

function sampleResult(overrides: Partial<FlowRunResult> = {}): FlowRunResult {
  const { catalog } = loadCatalog({
    flows: [
      {
        id: 'login',
        name: 'Sign in',
        steps: [{ id: 'tap', name: 'Tap', action: 'app.ping' }],
      },
    ],
  });
  return {
    status: 'fail',
    flow: catalog.flows[0]!,
    seed: 7,
    timestamp: '1',
    durationMs: 1500,
    error: 'Email <missing> & "quoted"',
    vars: { greeting: 'hello' },
    steps: [
      {
        stepId: 'email',
        stepName: 'Email',
        action: 'ui.enterText',
        outcome: 'success',
        result: { status: 'ok', text: '***', sensitive: true },
        extracted: {},
        resolvedParams: { text: '***' },
        durationMs: 20,
        attempt: 0,
      },
      {
        stepId: 'wait',
        stepName: 'Wait',
        action: 'ui.waitFor',
        outcome: 'failed',
        result: {},
        extracted: {},
        resolvedParams: {},
        error: 'Timed out',
        durationMs: 200,
        attempt: 0,
      },
      {
        stepId: 'later',
        stepName: 'Later',
        action: 'ui.tap',
        outcome: 'skipped',
        result: {},
        extracted: {},
        resolvedParams: {},
        durationMs: 0,
        attempt: 0,
      },
    ],
    ...overrides,
  };
}

describe('run reports', () => {
  it('writes a JSON report with masked step results', () => {
    const json = JSON.parse(toJsonReport(sampleResult())) as {
      format: string;
      runs: Array<{ steps: Array<{ result: { text?: string } }> }>;
    };
    expect(json.format).toBe('fanny-web-report');
    expect(json.runs[0]!.steps[0]!.result.text).toBe('***');
    expect(toJsonReport(sampleResult())).not.toContain('secret');
  });

  it('writes JUnit with failures, skips, and escaped text', () => {
    const xml = toJunitReport(sampleResult());
    expect(xml).toContain('<testsuites tests="3" failures="1" skipped="1"');
    expect(xml).toContain('<failure message="Timed out">Timed out</failure>');
    expect(xml).toContain('<skipped/>');
    expect(xml).not.toContain('<missing>');
    const batch = toJunitReport([
      sampleResult(),
      sampleResult({ status: 'pass', error: undefined, steps: [] }),
    ]);
    expect(batch).toContain('tests="3"');
  });
});

describe('exportToPlaywright', () => {
  it('translates portable steps and leaves TODO comments otherwise', () => {
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Sample',
          steps: [
            {
              id: 'email',
              name: 'Email',
              action: 'ui.enterText',
              params: { identifier: 'email', text: 'reader@example.com' },
            },
            {
              id: 'go',
              name: 'Go',
              action: 'ui.tap',
              params: { text: 'Sign in' },
              extensions: { web: { selector: '#sign-in' } },
            },
            {
              id: 'list',
              name: 'List',
              action: 'ui.waitFor',
              params: { identifier: 'note-list' },
            },
            {
              id: 'shot',
              name: 'Shot',
              action: 'ui.screenshot',
              params: { name: 'home' },
            },
            {
              id: 'flutter',
              name: 'Flutter tap',
              action: 'ui.tap',
              params: { type: 'AppButton' },
            },
          ],
        },
      ],
    });
    const source = exportToPlaywright(catalog.flows[0]!);
    expect(source).toContain(
      'await page.getByTestId("email").fill("reader@example.com");',
    );
    expect(source).toContain('await page.locator("#sign-in").click();');
    expect(source).toContain(
      'await expect(page.getByTestId("note-list")).toBeVisible();',
    );
    expect(source).toContain(
      '// TODO: Shot: ui.screenshot is not translated to Playwright',
    );
    expect(source).toContain(
      '// TODO: Flutter tap: finder "type" is not available in Playwright export',
    );
    expect(source).not.toContain('getByText("reader@example.com")');
  });
});
