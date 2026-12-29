/**
 * JSON and JUnit reports from a flow run result.
 * Password values are already masked on the run result.
 */
import type { FlowRunResult, StepRunResult } from './runner/types.js';

export type JsonReportStep = {
  stepId: string;
  stepName: string;
  action: string;
  outcome: StepRunResult['outcome'];
  durationMs: number;
  attempt: number;
  error?: string;
  result: Record<string, unknown>;
  extracted: Record<string, unknown>;
};

export type JsonReportRun = {
  status: FlowRunResult['status'];
  flowId: string;
  flowName: string;
  seed: number;
  durationMs: number;
  error?: string;
  vars: Record<string, unknown>;
  steps: JsonReportStep[];
};

export type JsonReport = {
  format: 'fanny-web-report';
  runs: JsonReportRun[];
};

function asRuns(
  result: FlowRunResult | readonly FlowRunResult[],
): FlowRunResult[] {
  if (Array.isArray(result)) return [...result];
  return [result as FlowRunResult];
}

function jsonStep(step: StepRunResult): JsonReportStep {
  return {
    stepId: step.stepId,
    stepName: step.stepName,
    action: step.action,
    outcome: step.outcome,
    durationMs: step.durationMs,
    attempt: step.attempt,
    ...(step.error ? { error: step.error } : {}),
    result: step.result,
    extracted: step.extracted,
  };
}

function jsonRun(result: FlowRunResult): JsonReportRun {
  return {
    status: result.status,
    flowId: result.flow.id,
    flowName: result.flow.name,
    seed: result.seed,
    durationMs: result.durationMs,
    ...(result.error ? { error: result.error } : {}),
    vars: result.vars,
    steps: result.steps.map(jsonStep),
  };
}

/** Pretty JSON report for one run, or a batch of runs. */
export function toJsonReport(
  result: FlowRunResult | readonly FlowRunResult[],
): string {
  const report: JsonReport = {
    format: 'fanny-web-report',
    runs: asRuns(result).map(jsonRun),
  };
  return `${JSON.stringify(report, null, 2)}\n`;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function seconds(ms: number): string {
  return (ms / 1000).toFixed(3);
}

function junitSuite(result: FlowRunResult): {
  xml: string;
  tests: number;
  failures: number;
  skipped: number;
  durationMs: number;
} {
  let failures = 0;
  let skipped = 0;
  const cases: string[] = [];

  for (const step of result.steps) {
    const name = xmlEscape(step.stepName || step.stepId);
    const classname = xmlEscape(result.flow.id);
    const time = seconds(step.durationMs);
    const open = `    <testcase classname="${classname}" name="${name}" time="${time}">`;
    if (step.outcome === 'failed' || step.outcome === 'blocked') {
      failures += 1;
      const message = xmlEscape(step.error ?? step.outcome);
      cases.push(
        `${open}\n      <failure message="${message}">${message}</failure>\n    </testcase>`,
      );
    } else if (step.outcome === 'skipped') {
      skipped += 1;
      cases.push(`${open}\n      <skipped/>\n    </testcase>`);
    } else {
      cases.push(`${open}</testcase>`);
    }
  }

  if (result.steps.length === 0 && result.status !== 'pass') {
    failures += 1;
    const message = xmlEscape(result.error ?? result.status);
    cases.push(
      `    <testcase classname="${xmlEscape(result.flow.id)}" name="${xmlEscape(result.flow.name)}" time="${seconds(result.durationMs)}">\n      <failure message="${message}">${message}</failure>\n    </testcase>`,
    );
  }

  const tests = Math.max(result.steps.length, cases.length);
  const xml = [
    `  <testsuite name="${xmlEscape(result.flow.name)}" tests="${tests}" failures="${failures}" skipped="${skipped}" time="${seconds(result.durationMs)}">`,
    ...cases,
    '  </testsuite>',
  ].join('\n');

  return { xml, tests, failures, skipped, durationMs: result.durationMs };
}

/** JUnit XML for one run, or a batch with one suite per flow. */
export function toJunitReport(
  result: FlowRunResult | readonly FlowRunResult[],
): string {
  const suites = asRuns(result).map(junitSuite);
  const tests = suites.reduce((sum, suite) => sum + suite.tests, 0);
  const failures = suites.reduce((sum, suite) => sum + suite.failures, 0);
  const skipped = suites.reduce((sum, suite) => sum + suite.skipped, 0);
  const durationMs = suites.reduce((sum, suite) => sum + suite.durationMs, 0);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites tests="${tests}" failures="${failures}" skipped="${skipped}" time="${seconds(durationMs)}">`,
    ...suites.map((suite) => suite.xml),
    '</testsuites>',
    '',
  ].join('\n');
}
