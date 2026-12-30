import { describe, expect, it } from 'vitest';
import {
  CUCUMBER_PROTOCOL_VERSION,
  cucumberBatchFileName,
  cucumberFileNameFor,
  toCucumberReport,
} from './cucumber-report.js';
import { loadCatalog } from './catalog.js';
import type {
  FlowRunResult,
  StepOutcome,
  StepRunResult,
} from './runner/types.js';

const before = Uint8Array.from([137, 80, 78, 71, 1, 2, 3]);
const after = Uint8Array.from([137, 80, 78, 71, 9, 8, 7]);
const filmstrip = Uint8Array.from([137, 80, 78, 71, 4, 4, 4]);
const startedAt = new Date(Date.UTC(2026, 1, 16, 15, 42, 33));

function checkoutFlow() {
  const { catalog } = loadCatalog({
    flows: [
      {
        id: 'checkout_ui',
        name: 'Checkout',
        description: 'Buy one thing.',
        steps: [
          { id: 'open', name: 'Open the cart', action: 'ui.tap' },
          { id: 'retry', name: 'Nudge the list', action: 'ui.tap' },
          { id: 'pay', name: 'Tap Checkout', action: 'ui.tap' },
          { id: 'sync', name: 'Sync the order', action: 'mw.call' },
          { id: 'receipt', name: 'Wait for the receipt', action: 'ui.waitFor' },
          { id: 'never', name: 'Never ran', action: 'ui.tap' },
        ],
      },
    ],
  });
  return catalog.flows[0]!;
}

function step(
  flow: FlowRunResult['flow'],
  index: number,
  outcome: StepOutcome,
  extras: Partial<StepRunResult> = {},
): StepRunResult {
  const def = flow.steps[index]!;
  return {
    stepId: def.id,
    stepName: def.name,
    action: def.action,
    outcome,
    result: {},
    extracted: {},
    resolvedParams: {},
    durationMs: 250,
    attempt: 0,
    ...extras,
  };
}

function failedRun(): FlowRunResult {
  const flow = checkoutFlow();
  return {
    status: 'fail',
    flow,
    seed: 1,
    timestamp: '1',
    durationMs: 1250,
    error: 'payment screen never appeared',
    vars: {},
    steps: [
      step(flow, 0, 'success', { result: { screenshot: filmstrip } }),
      step(flow, 1, 'flaky', { error: 'first attempt missed' }),
      step(flow, 2, 'failed', {
        error: 'payment screen never appeared',
        result: { beforeScreenshot: before, screenshot: after },
      }),
      step(flow, 3, 'blocked', { error: 'precondition failed' }),
      step(flow, 4, 'skipped', { durationMs: 0 }),
    ],
  };
}

function envelopes(ndjson: string): Record<string, unknown>[] {
  return ndjson
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function ofType(items: Record<string, unknown>[], type: string) {
  return items
    .filter((item) => type in item)
    .map((item) => item[type] as Record<string, unknown>);
}

describe('toCucumberReport', () => {
  it('returns null before anything has run', () => {
    expect(toCucumberReport([])).toBeNull();
  });

  it('writes one envelope per line, meta first and testRunFinished last', () => {
    const report = toCucumberReport([failedRun()], { startedAt })!;
    expect(report.endsWith('\n')).toBe(true);
    const items = envelopes(report);
    expect(items.length).toBeGreaterThan(0);
    for (const envelope of items) {
      expect(Object.keys(envelope)).toHaveLength(1);
    }
    expect(Object.keys(items[0]!)).toEqual(['meta']);
    expect(Object.keys(items[items.length - 1]!)).toEqual(['testRunFinished']);
    expect(ofType(items, 'meta')[0]!.protocolVersion).toBe(
      CUCUMBER_PROTOCOL_VERSION,
    );
  });

  it('keeps pickle, AST, test case, and attachment ids in agreement', () => {
    const items = envelopes(toCucumberReport([failedRun()], { startedAt })!);
    const document = ofType(items, 'gherkinDocument')[0]!;
    const feature = document.feature as Record<string, unknown>;
    const scenario = (
      feature.children as { scenario: Record<string, unknown> }[]
    )[0]!.scenario;
    const astStepIds = new Set(
      (scenario.steps as { id: string }[]).map((step) => step.id),
    );
    expect(astStepIds.size).toBe(checkoutFlow().steps.length);

    const pickle = ofType(items, 'pickle')[0]!;
    expect(pickle.astNodeIds).toEqual([scenario.id]);
    const pickleStepIds: string[] = [];
    for (const step of pickle.steps as { id: string; astNodeIds: string[] }[]) {
      pickleStepIds.push(step.id);
      expect(astStepIds.has(step.astNodeIds[0]!)).toBe(true);
    }

    const testCase = ofType(items, 'testCase')[0]!;
    expect(testCase.pickleId).toBe(pickle.id);
    const testStepIds = (testCase.testSteps as { id: string }[]).map(
      (step) => step.id,
    );
    expect(testStepIds).toHaveLength(checkoutFlow().steps.length);

    const started = ofType(items, 'testCaseStarted')[0]!;
    expect(started.testCaseId).toBe(testCase.id);
    for (const type of ['testStepStarted', 'testStepFinished']) {
      for (const message of ofType(items, type)) {
        expect(message.testCaseStartedId).toBe(started.id);
        expect(testStepIds).toContain(message.testStepId);
      }
    }
    for (const attachment of ofType(items, 'attachment')) {
      expect(attachment.testCaseStartedId).toBe(started.id);
      expect(testStepIds).toContain(attachment.testStepId);
    }
  });

  it('points each step location at its own Gherkin line', () => {
    const items = envelopes(toCucumberReport([failedRun()], { startedAt })!);
    const source = ofType(items, 'source')[0]!;
    const document = ofType(items, 'gherkinDocument')[0]!;
    expect(source.uri).toBe(document.uri);
    expect(source.mediaType).toBe('text/x.cucumber.gherkin+plain');
    const lines = String(source.data).split('\n');
    const feature = document.feature as Record<string, unknown>;
    const featureLine = (feature.location as { line: number }).line;
    expect(lines[featureLine - 1]).toBe('Feature: Checkout');
    const scenario = (
      feature.children as { scenario: Record<string, unknown> }[]
    )[0]!.scenario;
    const scenarioLine = (scenario.location as { line: number }).line;
    expect(lines[scenarioLine - 1]).toBe('  Scenario: Checkout');
    for (const step of scenario.steps as {
      keyword: string;
      text: string;
      location: { line: number };
    }[]) {
      expect(lines[step.location.line - 1]).toBe(
        `    ${step.keyword}${step.text}`,
      );
    }
  });

  it('reads keywords as given, when, then', () => {
    const items = envelopes(toCucumberReport([failedRun()], { startedAt })!);
    const feature = ofType(items, 'gherkinDocument')[0]!.feature as Record<
      string,
      unknown
    >;
    const scenario = (
      feature.children as { scenario: Record<string, unknown> }[]
    )[0]!.scenario;
    const keywords = (scenario.steps as { keyword: string }[]).map(
      (step) => step.keyword,
    );
    expect(keywords[0]).toBe('Given ');
    expect(keywords[1]).toBe('When ');
    expect(keywords[4]).toBe('Then ');
  });

  it('attaches failure PNGs only', () => {
    const attachments = ofType(
      envelopes(toCucumberReport([failedRun()], { startedAt })!),
      'attachment',
    );
    expect(attachments.map((item) => item.fileName)).toEqual([
      'pay-before.png',
      'pay-after.png',
    ]);
    for (const attachment of attachments) {
      expect(attachment.mediaType).toBe('image/png');
      expect(attachment.contentEncoding).toBe('BASE64');
    }
    expect(Buffer.from(String(attachments[0]!.body), 'base64')).toEqual(
      Buffer.from(before),
    );
    expect(Buffer.from(String(attachments[1]!.body), 'base64')).toEqual(
      Buffer.from(after),
    );
  });

  it('attaches curl text for every step that made a call', () => {
    const flow = checkoutFlow();
    const run = failedRun();
    run.steps[0] = step(flow, 0, 'success', {
      result: { curl: "curl -X POST 'https://api.example.com/sessions'" },
    });
    run.steps[2] = step(flow, 2, 'failed', {
      error: 'payment screen never appeared',
      result: {
        screenshot: after,
        curlCommands: [
          "curl -X POST 'https://api.example.com/pay'",
          "curl -X POST 'https://api.example.com/pay' --retry",
        ],
      },
    });
    const attachments = ofType(
      envelopes(toCucumberReport([run], { startedAt })!),
      'attachment',
    );
    const text = attachments.filter((item) => item.mediaType === 'text/plain');
    expect(text.map((item) => item.fileName)).toEqual([
      'open-requests.sh',
      'pay-requests.sh',
    ]);
    expect(text[0]!.body).toBe(
      "curl -X POST 'https://api.example.com/sessions'",
    );
    expect(text[1]!.body).toBe(
      "curl -X POST 'https://api.example.com/pay'\n\ncurl -X POST 'https://api.example.com/pay' --retry",
    );
    expect(
      attachments.filter((item) => item.mediaType === 'image/png'),
    ).toHaveLength(1);
  });

  it('maps outcomes onto Cucumber statuses', () => {
    const items = envelopes(toCucumberReport([failedRun()], { startedAt })!);
    const results = ofType(items, 'testStepFinished').map(
      (item) => item.testStepResult as Record<string, unknown>,
    );
    expect(results.map((item) => item.status)).toEqual([
      'PASSED',
      'PASSED',
      'FAILED',
      'FAILED',
      'SKIPPED',
      'SKIPPED',
    ]);
    expect(String(results[1]!.message)).toContain('Passed after a retry');
    expect(results[2]!.message).toBe('payment screen never appeared');
    expect(String(results[3]!.message).startsWith('blocked:')).toBe(true);
    expect(results[0]!.duration).toEqual({ seconds: 0, nanos: 250_000_000 });
    expect(ofType(items, 'testRunFinished')[0]!.success).toBe(false);
  });

  it('reports success for a clean run', () => {
    const flow = checkoutFlow();
    const run: FlowRunResult = {
      status: 'pass',
      flow,
      seed: 1,
      timestamp: '1',
      durationMs: 1500,
      vars: {},
      steps: flow.steps.map((_, index) => step(flow, index, 'success')),
    };
    const items = envelopes(toCucumberReport([run], { startedAt })!);
    expect(ofType(items, 'testRunFinished')[0]!.success).toBe(true);
    expect(ofType(items, 'attachment')).toEqual([]);
  });

  it('writes the same bytes for the same input', () => {
    const build = () => toCucumberReport([failedRun()], { startedAt });
    expect(build()).toBe(build());
  });

  it('names single-run and batch files like Flutter', () => {
    const at = new Date(2026, 1, 16, 15, 42, 33);
    expect(cucumberFileNameFor({ id: 'checkout_ui' }, at)).toBe(
      'fanny-checkout_ui-20260216-154233.ndjson',
    );
    expect(cucumberBatchFileName(at)).toBe(
      'fanny-run-all-20260216-154233.ndjson',
    );
  });
});
