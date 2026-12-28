/**
 * Spec conformance cases that apply to the platform-independent core.
 * Cases that need the step runner / DOM are listed and skipped.
 *
 * Source: https://github.com/fannyflows/fanny/tree/main/spec/conformance
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CatalogValidationError,
  createRandom,
  evaluateExpect,
  expandFlow,
  extractFields,
  interpolate,
  loadCatalog,
  validateCatalog,
  type FannyAssertion,
  type FannyStep,
} from './index.js';

type HandlerStub = {
  result?: Record<string, unknown>;
  echoParams?: boolean;
  equalKeys?: string[];
  throws?: string;
  failTimes?: number;
};

type ConformanceCase = {
  id: string;
  description: string;
  requires?: string[];
  seed?: number;
  catalog: Record<string, unknown>;
  runFlowId?: string;
  handlers?: Record<string, HandlerStub>;
  ui?: Record<string, unknown>;
  expect: {
    catalogError?: boolean;
    catalogWarning?: boolean;
    schemaError?: boolean;
    flow?: 'pass' | 'fail';
    stepOutcomes?: string[];
    vars?: Record<string, unknown>;
    errorContains?: string;
    sameSeedRepeat?: boolean;
    parsedExtensions?: unknown;
  };
};

const casesDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'conformance',
  'cases',
);

function readCase(file: string): ConformanceCase {
  return JSON.parse(
    readFileSync(join(casesDir, file), 'utf8'),
  ) as ConformanceCase;
}

const allFiles = readdirSync(casesDir)
  .filter((name) => name.endsWith('.json'))
  .sort();

/** Needs full step runner lifecycle (retry, alwaysRun, when, unknown action). */
const RUNNER_PENDING = new Set([
  'always-run-after-failure',
  'continue-on-fail',
  'expect-fails',
  'repeat-times',
  'require-blocks',
  'retry-flaky',
  'unknown-action-fails',
  'variables-extract-interpolate',
  'when-platform-skip',
  // Catalog load covered separately; flow-pass needs handlers.
  'version-1.0',
  'version-missing',
  'version-newer-minor',
]);

/** Needs live DOM / UI driver. */
const UI_PENDING = new Set([
  'ui-exact-text-miss',
  'ui-identifier-miss',
  'ui-identifier-tap',
  'ui-tap-by-text',
  'ui-wait-for-text',
]);

/** Core can evaluate expect against stubbed handler results / interpolation. */
const CORE_EXPECT_CASES = new Set([
  'not-empty-fails-empty-collections',
  'not-empty-fails-empty-string',
  'not-empty-fails-null',
  'not-empty-fails-whitespace',
  'not-empty-passes',
  'random-seed-deterministic',
  'today-local-date',
]);

function handlerResult(
  step: FannyStep,
  stub: HandlerStub | undefined,
  resolvedParams: Record<string, unknown>,
): Record<string, unknown> {
  if (!stub) {
    throw new Error(`No handler stub for ${step.action}`);
  }
  if (stub.echoParams) {
    const result: Record<string, unknown> = { ...resolvedParams };
    if (stub.equalKeys && stub.equalKeys.length >= 2) {
      const [a, b] = stub.equalKeys;
      result.equal = result[a!] === result[b!];
    }
    return result;
  }
  return { ...(stub.result ?? {}) };
}

function runCoreExpectCase(c: ConformanceCase): {
  outcomes: string[];
  vars: Record<string, unknown>;
  error?: string;
} {
  const { catalog } = loadCatalog(c.catalog);
  const flow = catalog.flows.find((f) => f.id === c.runFlowId)!;
  const outcomes: string[] = [];
  const vars: Record<string, unknown> = {};
  let error: string | undefined;
  let stopped = false;

  for (const step of flow.steps) {
    if (stopped && !step.alwaysRun) {
      outcomes.push('skipped');
      continue;
    }

    const random =
      c.seed !== undefined ? createRandom(c.seed) : createRandom(1);
    const resolvedParams = interpolate(step.params, {
      vars,
      timestamp: '1',
      random,
      where: `step "${step.id}"`,
    }) as Record<string, unknown>;

    const stub = c.handlers?.[step.action];
    const result = handlerResult(step, stub, resolvedParams);
    const failure = evaluateExpect(step.expect as FannyAssertion[], result);
    if (failure) {
      outcomes.push('failed');
      error ??= failure.message;
      if (!step.continueOnFail) stopped = true;
      continue;
    }

    const extracted = extractFields(result, step.extract);
    for (const [key, value] of Object.entries(extracted)) {
      if (value != null) vars[key] = value;
    }
    outcomes.push('success');
  }

  return { outcomes, vars, error };
}

describe('spec conformance (core)', () => {
  it('ships every published case file', () => {
    expect(allFiles.length).toBe(29);
  });

  for (const file of allFiles) {
    const c = readCase(file);

    if (c.expect.schemaError) {
      it(`${c.id}: rejects the catalog (schemaError)`, () => {
        const issues = validateCatalog(c.catalog);
        expect(issues.length).toBeGreaterThan(0);
        expect(() => loadCatalog(c.catalog)).toThrow(CatalogValidationError);
      });
      continue;
    }

    if (c.expect.catalogError) {
      it(`${c.id}: rejects the catalog`, () => {
        const issues = validateCatalog(c.catalog);
        expect(issues.length).toBeGreaterThan(0);
        expect(() => loadCatalog(c.catalog)).toThrow(CatalogValidationError);
      });
      continue;
    }

    if (UI_PENDING.has(c.id)) {
      it.skip(`${c.id}: pending (needs DOM / UI driver) — ${c.description}`, () => {
        /* runner+DOM */
      });
      continue;
    }

    if (c.id === 'extensions-unknown-namespace') {
      it(`${c.id}: loads and keeps unknown extensions namespaces`, () => {
        const { catalog } = loadCatalog(c.catalog);
        expect(catalog.extensions?.web).toEqual({ viewport: 'desktop' });
        expect(catalog.flows[0]!.extensions?.web).toEqual({ route: '/home' });
        expect(catalog.flows[0]!.steps[0]!.extensions?.web).toEqual({
          selector: '#ok',
        });
        expect(catalog.flows[0]!.steps[0]!.extensions?.android).toEqual({
          resourceId: 'ok',
        });
      });
      continue;
    }

    if (c.id === 'shared-flow-runflow') {
      it(`${c.id}: expands ui.runFlow and resolves $params`, () => {
        const { catalog } = loadCatalog(c.catalog);
        const main = catalog.flows.find((f) => f.id === c.runFlowId)!;
        const expanded = expandFlow(main, catalog);
        expect(expanded.steps).toHaveLength(1);
        expect(expanded.steps[0]!.id).toBe('call__greet');
        expect(expanded.steps[0]!.params.hello).toBe('Hi Ada');
        expect(expanded.steps[0]!.expect[0]!.equals).toBe('Hi Ada');
      });
      continue;
    }

    if (c.expect.catalogWarning) {
      it(`${c.id}: loads with a newer-minor warning`, () => {
        const result = loadCatalog(c.catalog);
        expect(result.warning).toBeTruthy();
      });
      continue;
    }

    if (
      c.id === 'version-1.0' ||
      c.id === 'version-missing' ||
      c.id === 'version-newer-minor'
    ) {
      it(`${c.id}: catalog loads for format check`, () => {
        const result = loadCatalog(c.catalog);
        expect(result.catalog.flows[0]!.id).toBe('main');
        if (c.id === 'version-newer-minor') {
          expect(result.warning).toBeTruthy();
        } else {
          expect(result.version).toBe('1.0');
        }
      });
      continue;
    }

    if (CORE_EXPECT_CASES.has(c.id)) {
      it(`${c.id}: ${c.description}`, () => {
        const first = runCoreExpectCase(c);

        if (c.expect.sameSeedRepeat) {
          const second = runCoreExpectCase(c);
          expect(first.vars).toEqual(second.vars);
        }

        if (c.expect.stepOutcomes) {
          expect(first.outcomes).toEqual(c.expect.stepOutcomes);
        }
        if (c.expect.flow === 'pass') {
          expect(first.outcomes.every((o) => o === 'success')).toBe(true);
          expect(first.error).toBeUndefined();
        }
        if (c.expect.flow === 'fail') {
          expect(first.outcomes.includes('failed')).toBe(true);
        }
        if (c.expect.errorContains) {
          expect(first.error).toContain(c.expect.errorContains);
        }
        if (c.expect.vars) {
          expect(first.vars).toEqual(c.expect.vars);
        }
      });
      continue;
    }

    if (RUNNER_PENDING.has(c.id)) {
      it.skip(`${c.id}: pending (needs step runner) — ${c.description}`, () => {
        /* runner */
      });
      continue;
    }

    it(`${c.id}: unexpected unclassified case`, () => {
      throw new Error(`Conformance case ${c.id} was not classified`);
    });
  }
});
