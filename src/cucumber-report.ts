/**
 * Cucumber Messages (NDJSON) for a run, matching Flutter `FlowCucumberReport`.
 *
 * A flow has no Gherkin source, so one is synthesised: a feature per flow,
 * a single scenario, one step per flow step. Failed and blocked screenshots
 * ride along as BASE64 attachments. Curl commands and app logs ride along
 * as plain text for every step that recorded them.
 */

import type { FlowRunResult, StepRunResult } from './runner/types.js';
import type { FannyFlow, FannyStep } from './types.js';

/** Cucumber Messages schema version this output targets. */
export const CUCUMBER_PROTOCOL_VERSION = '35.0.0';

/**
 * Keep in step with `version` in package.json.
 *
 * It rides in the report's `meta.implementation.version`.
 */
export const CUCUMBER_IMPLEMENTATION_VERSION = '0.0.0';

const MEDIA_TYPE = 'text/x.cucumber.gherkin+plain';
const LANGUAGE = 'en';

export type CucumberReportOptions = {
  startedAt?: Date;
  /** Batch wall-clock time, used when `startedAt` is omitted. */
  elapsedMs?: number;
  idSeed?: number;
};

type Envelope = Record<string, unknown>;

/** NDJSON for one run or a Run All batch, or null when nothing has run. */
export function toCucumberReport(
  results: readonly FlowRunResult[],
  options: CucumberReportOptions = {},
): string | null {
  if (results.length === 0) return null;

  const ids = new IdFactory(options.idSeed ?? 0);
  const lines: string[] = [];
  const elapsed = options.elapsedMs ?? totalDuration(results);
  let clock = new Date(options.startedAt?.getTime() ?? Date.now() - elapsed);

  lines.push(encode({ meta: meta() }));

  const documents = results.map((result) => buildDocument(result.flow, ids));
  for (const doc of documents) {
    lines.push(encode({ source: doc.source }));
    lines.push(encode({ gherkinDocument: doc.gherkinDocument }));
    lines.push(encode({ pickle: doc.pickle }));
  }

  const testRunStartedId = ids.next();
  lines.push(
    encode({
      testRunStarted: {
        id: testRunStartedId,
        timestamp: timestamp(clock),
      },
    }),
  );

  let success = true;
  for (let runIndex = 0; runIndex < results.length; runIndex++) {
    const result = results[runIndex]!;
    const doc = documents[runIndex]!;
    const steps = result.flow.steps;
    const testStepIds = steps.map(() => ids.next());
    const testCaseId = ids.next();
    lines.push(
      encode({
        testCase: {
          id: testCaseId,
          pickleId: doc.pickleId,
          testSteps: steps.map((_, i) => ({
            id: testStepIds[i],
            pickleStepId: doc.pickleStepIds[i],
          })),
          testRunStartedId,
        },
      }),
    );

    const testCaseStartedId = ids.next();
    lines.push(
      encode({
        testCaseStarted: {
          attempt: 0,
          id: testCaseStartedId,
          testCaseId,
          timestamp: timestamp(clock),
        },
      }),
    );

    for (let i = 0; i < steps.length; i++) {
      const stepResult = result.steps[i] ?? null;
      lines.push(
        encode({
          testStepStarted: {
            testCaseStartedId,
            testStepId: testStepIds[i],
            timestamp: timestamp(clock),
          },
        }),
      );

      if (stepResult) {
        if (isProblem(stepResult)) success = false;
        for (const attachment of attachments({
          step: steps[i]!,
          result: stepResult,
          testCaseStartedId,
          testStepId: testStepIds[i]!,
          at: clock,
        })) {
          lines.push(encode({ attachment }));
        }
      }

      const durationMs = stepResult?.durationMs ?? 0;
      clock = new Date(clock.getTime() + durationMs);

      lines.push(
        encode({
          testStepFinished: {
            testCaseStartedId,
            testStepId: testStepIds[i],
            testStepResult: stepResultPayload(stepResult, durationMs),
            timestamp: timestamp(clock),
          },
        }),
      );
    }

    lines.push(
      encode({
        testCaseFinished: {
          testCaseStartedId,
          timestamp: timestamp(clock),
          willBeRetried: false,
        },
      }),
    );
  }

  lines.push(
    encode({
      testRunFinished: {
        success,
        timestamp: timestamp(clock),
        testRunStartedId,
      },
    }),
  );

  return `${lines.join('\n')}\n`;
}

/** `fanny-<flow id>-20260216-154233.ndjson` */
export function cucumberFileNameFor(
  flow: Pick<FannyFlow, 'id'>,
  at: Date = new Date(),
): string {
  return `fanny-${slug(flow.id)}-${stamp(at)}.ndjson`;
}

/** `fanny-run-all-20260216-154233.ndjson` */
export function cucumberBatchFileName(at: Date = new Date()): string {
  return `fanny-run-all-${stamp(at)}.ndjson`;
}

function totalDuration(results: readonly FlowRunResult[]): number {
  let total = 0;
  for (const result of results) {
    for (const step of result.steps) total += step.durationMs;
  }
  return total;
}

function meta(): Envelope {
  return {
    protocolVersion: CUCUMBER_PROTOCOL_VERSION,
    implementation: {
      name: 'Fanny',
      version: CUCUMBER_IMPLEMENTATION_VERSION,
    },
    runtime: { name: '@fannyflows/web' },
    os: { name: osName() },
    cpu: { name: 'unknown' },
  };
}

function osName(): string {
  if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
    return 'web';
  }
  const platform =
    typeof process !== 'undefined' ? process.platform : 'unknown';
  if (platform === 'darwin') return 'macos';
  if (platform === 'win32') return 'windows';
  return platform;
}

function stepResultPayload(
  result: StepRunResult | null,
  durationMs: number,
): Envelope {
  const error = result?.error?.trim();
  const hasError = Boolean(error);
  const status =
    result?.outcome === 'success' || result?.outcome === 'flaky'
      ? 'PASSED'
      : result?.outcome === 'failed' || result?.outcome === 'blocked'
        ? 'FAILED'
        : 'SKIPPED';
  const message =
    result?.outcome === 'flaky'
      ? hasError
        ? `Passed after a retry. First attempt: ${error}`
        : 'Passed after a retry.'
      : result?.outcome === 'failed'
        ? hasError
          ? error
          : 'failed'
        : result?.outcome === 'blocked'
          ? hasError
            ? `blocked: ${error}`
            : 'blocked'
          : null;
  return {
    duration: durationOf(durationMs),
    ...(message ? { message } : {}),
    status,
  };
}

function attachments(input: {
  step: FannyStep;
  result: StepRunResult;
  testCaseStartedId: string;
  testStepId: string;
  at: Date;
}): Envelope[] {
  const { step, result, testCaseStartedId, testStepId, at } = input;
  const out: Envelope[] = [];

  const addImage = (bytes: Uint8Array | null, suffix: string): void => {
    if (!bytes || bytes.length === 0) return;
    out.push({
      body: bytesToBase64(bytes),
      contentEncoding: 'BASE64',
      fileName: `${slug(step.id)}-${suffix}.png`,
      mediaType: 'image/png',
      testCaseStartedId,
      testStepId,
      timestamp: timestamp(at),
    });
  };

  if (isProblem(result)) {
    addImage(screenshotBytes(result.result.beforeScreenshot), 'before');
    addImage(
      screenshotBytes(result.result.screenshot) ??
        screenshotBytes(result.result.dataUrl),
      'after',
    );
  }

  const appLogs = stringList(result.result.appLogs);
  const appErrors = stringList(result.result.appErrors);
  if (appLogs.length > 0 || appErrors.length > 0) {
    const parts: string[] = [];
    if (appErrors.length > 0) {
      parts.push(`App errors:\n${appErrors.join('\n\n')}`);
    }
    if (appLogs.length > 0) {
      parts.push(`App logs:\n${appLogs.join('\n')}`);
    }
    out.push({
      body: parts.join('\n\n'),
      contentEncoding: 'IDENTITY',
      fileName: `${slug(step.id)}-app-logs.txt`,
      mediaType: 'text/plain',
      testCaseStartedId,
      testStepId,
      timestamp: timestamp(at),
    });
  }

  const curls = curlCommands(result.result);
  if (curls.length > 0) {
    out.push({
      body: curls.join('\n\n'),
      contentEncoding: 'IDENTITY',
      fileName: `${slug(step.id)}-requests.sh`,
      mediaType: 'text/plain',
      testCaseStartedId,
      testStepId,
      timestamp: timestamp(at),
    });
  }

  return out;
}

function isProblem(result: StepRunResult): boolean {
  return result.outcome === 'failed' || result.outcome === 'blocked';
}

function curlCommands(result: Record<string, unknown>): string[] {
  const listed = stringList(result.curlCommands);
  if (listed.length > 0) return listed;
  return typeof result.curl === 'string' && result.curl.trim()
    ? [result.curl]
    : [];
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function screenshotBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (Array.isArray(value) && value.every((item) => typeof item === 'number')) {
    return Uint8Array.from(value);
  }
  if (typeof value !== 'string' || value.length === 0) return null;
  const base64 = value.startsWith('data:')
    ? value.slice(value.indexOf(',') + 1)
    : value;
  try {
    return base64ToBytes(base64);
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(value, 'base64'));
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function timestamp(at: Date): { seconds: number; nanos: number } {
  const ms = at.getTime();
  return {
    seconds: Math.floor(ms / 1000),
    nanos: (ms % 1000) * 1_000_000,
  };
}

function durationOf(durationMs: number): { seconds: number; nanos: number } {
  const safe = Math.max(0, durationMs);
  return {
    seconds: Math.floor(safe / 1000),
    nanos: (safe % 1000) * 1_000_000,
  };
}

function encode(envelope: Envelope): string {
  return JSON.stringify(envelope);
}

function slug(value: string): string {
  const next = value.replace(/[^A-Za-z0-9._-]+/g, '-');
  return next.length === 0 ? 'flow' : next;
}

function stamp(at: Date): string {
  const two = (value: number): string => value.toString().padStart(2, '0');
  return (
    `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}` +
    `-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`
  );
}

type FlowDocument = {
  pickleId: string;
  pickleStepIds: string[];
  source: Envelope;
  gherkinDocument: Envelope;
  pickle: Envelope;
};

function buildDocument(flow: FannyFlow, ids: IdFactory): FlowDocument {
  const uri = `fanny/${slug(flow.id)}.feature`;
  const name = flow.name.trim() === '' ? flow.id : flow.name;
  const lines: string[] = [];
  const write = (content: string): number => {
    lines.push(content);
    return lines.length;
  };

  const featureLine = write(`Feature: ${name}`);
  const descriptionLines: string[] = [];
  const description = flow.description.trim();
  if (description) {
    for (const raw of description.split('\n')) {
      const trimmed = raw.trim();
      const line = trimmed === '' ? '' : `  ${trimmed}`;
      descriptionLines.push(line);
      write(line);
    }
  }
  write('');
  const scenarioLine = write(`  Scenario: ${name}`);

  const scenarioId = ids.next();
  const astSteps: Envelope[] = [];
  const pickleSteps: Envelope[] = [];
  const pickleStepIds: string[] = [];

  for (let i = 0; i < flow.steps.length; i++) {
    const step = flow.steps[i]!;
    const stepText = step.name.trim() === '' ? step.id : step.name;
    const keywordType = keywordTypeOf(step, i);
    const keyword =
      keywordType === 'Context'
        ? 'Given '
        : keywordType === 'Outcome'
          ? 'Then '
          : 'When ';
    const stepLine = write(`    ${keyword}${stepText}`);
    const astId = ids.next();
    astSteps.push({
      location: { line: stepLine, column: 5 },
      keyword,
      keywordType,
      text: stepText,
      id: astId,
    });
    const pickleStepId = ids.next();
    pickleStepIds.push(pickleStepId);
    pickleSteps.push({
      astNodeIds: [astId],
      id: pickleStepId,
      type: keywordType,
      text: stepText,
    });
  }

  const pickleId = ids.next();
  return {
    pickleId,
    pickleStepIds,
    source: {
      uri,
      data: `${lines.join('\n')}\n`,
      mediaType: MEDIA_TYPE,
    },
    gherkinDocument: {
      uri,
      feature: {
        location: { line: featureLine, column: 1 },
        tags: [],
        language: LANGUAGE,
        keyword: 'Feature',
        name,
        description: descriptionLines.join('\n'),
        children: [
          {
            scenario: {
              location: { line: scenarioLine, column: 3 },
              tags: [],
              keyword: 'Scenario',
              name,
              description: '',
              steps: astSteps,
              examples: [],
              id: scenarioId,
            },
          },
        ],
      },
      comments: [],
    },
    pickle: {
      id: pickleId,
      uri,
      name,
      language: LANGUAGE,
      steps: pickleSteps,
      tags: [],
      astNodeIds: [scenarioId],
    },
  };
}

function keywordTypeOf(step: FannyStep, index: number): string {
  if (index === 0) return 'Context';
  const action = step.action;
  if (
    action.startsWith('ui.waitFor') ||
    action.startsWith('ui.assert') ||
    action.startsWith('ui.audit') ||
    step.expect.length > 0
  ) {
    return 'Outcome';
  }
  return 'Action';
}

class IdFactory {
  private nextId: number;

  constructor(seed: number) {
    this.nextId = seed;
  }

  next(): string {
    return `${this.nextId++}`;
  }
}
