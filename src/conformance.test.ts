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
  expandFlow,
  loadCatalog,
  validateCatalog,
} from './index.js';

type ConformanceCase = {
  id: string;
  description: string;
  requires?: string[];
  catalog: Record<string, unknown>;
  runFlowId?: string;
  handlers?: Record<string, unknown>;
  ui?: Record<string, unknown>;
  expect: {
    catalogError?: boolean;
    catalogWarning?: boolean;
    flow?: 'pass' | 'fail';
    stepOutcomes?: string[];
    vars?: Record<string, unknown>;
    errorContains?: string;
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

/** Needs step runner (handlers / lifecycle). */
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
  // Shared-flow run outcome needs handlers; expansion is covered below.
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

describe('spec conformance (core)', () => {
  it('ships every published case file', () => {
    expect(allFiles.length).toBe(21);
  });

  for (const file of allFiles) {
    const c = readCase(file);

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
      // Full flow pass is runner-pending.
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
