/**
 * Spec conformance cases for the portable core, flow runner, and DOM driver.
 *
 * Source: https://github.com/fannyflows/fanny/tree/main/spec/conformance
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CatalogValidationError,
  createRunner,
  expandFlow,
  loadCatalog,
  validateCatalog,
  type ActionHandler,
  type FannyCatalog,
  type FlowRunResult,
} from './index.js';

type HandlerStub = {
  result?: Record<string, unknown>;
  echoParams?: boolean;
  equalKeys?: string[];
  throws?: string;
  failTimes?: number;
};

type UiFixture = {
  buttonText?: string;
  afterTapText?: string;
  labelText?: string;
  buttonIdentifier?: string;
};

type ConformanceCase = {
  id: string;
  description: string;
  requires?: string[];
  seed?: number;
  catalog: Record<string, unknown>;
  runFlowId?: string;
  handlers?: Record<string, HandlerStub>;
  ui?: UiFixture;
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

const OTHER_PLATFORMS = [
  'ios',
  'android',
  'web',
  'macos',
  'windows',
  'linux',
] as const;

function prepareCatalog(
  catalog: Record<string, unknown>,
  platform: string,
): Record<string, unknown> {
  const copy = JSON.parse(JSON.stringify(catalog)) as Record<string, unknown>;
  const other = OTHER_PLATFORMS.find((p) => p !== platform) ?? 'ios';

  const walk = (node: unknown): void => {
    if (node && typeof node === 'object') {
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      const obj = node as Record<string, unknown>;
      const when = obj.when;
      if (when && typeof when === 'object' && !Array.isArray(when)) {
        const w = when as Record<string, unknown>;
        if (w.platform === '__other__') w.platform = other;
      }
      for (const value of Object.values(obj)) walk(value);
    }
  };
  walk(copy);
  return copy;
}

function registerStubs(
  runner: ReturnType<typeof createRunner>,
  handlers: Record<string, HandlerStub> | undefined,
): void {
  if (!handlers) return;
  for (const [action, spec] of Object.entries(handlers)) {
    let failuresLeft = spec.failTimes ?? 0;
    const handler: ActionHandler = async (params) => {
      if (failuresLeft > 0) {
        failuresLeft--;
        throw new Error(spec.throws ?? 'forced failure');
      }
      if (typeof spec.throws === 'string' && (spec.failTimes ?? 0) === 0) {
        throw new Error(spec.throws);
      }
      if (spec.echoParams) {
        const out: Record<string, unknown> = { ...params };
        if (spec.equalKeys && spec.equalKeys.length > 0) {
          const first = out[spec.equalKeys[0]!];
          out.equal = spec.equalKeys.every((key) => out[key] === first);
        }
        return out;
      }
      return { ...(spec.result ?? {}) };
    };
    runner.registerAction(action, handler);
  }
}

/** jsdom stand-in for the Flutter conformance widget harness. */
function mountUiFixture(ui: UiFixture | undefined): void {
  document.body.replaceChildren();
  if (!ui) return;
  const root = document.createElement('div');
  if (ui.labelText) {
    const label = document.createElement('p');
    label.textContent = ui.labelText;
    root.appendChild(label);
  }
  if (ui.buttonText) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = ui.buttonText;
    if (ui.buttonIdentifier) {
      button.setAttribute('data-testid', ui.buttonIdentifier);
    }
    button.addEventListener('click', () => {
      if (!ui.afterTapText) return;
      if (root.querySelector('[data-after-tap]')) return;
      const done = document.createElement('span');
      done.setAttribute('data-after-tap', 'true');
      done.textContent = ui.afterTapText;
      root.appendChild(done);
    });
    root.appendChild(button);
  }
  document.body.appendChild(root);
}

function mergedVars(result: FlowRunResult): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const step of result.steps) {
    for (const [key, value] of Object.entries(step.extracted)) {
      if (value != null) merged[key] = value;
    }
  }
  return merged;
}

async function runCase(
  c: ConformanceCase,
  catalog: FannyCatalog,
  platform: string,
): Promise<FlowRunResult> {
  const needsUi = c.requires?.includes('ui') === true;
  if (needsUi) mountUiFixture(c.ui);
  const runner = createRunner({
    enabled: true,
    catalog,
    platform,
    seed: c.seed,
    ...(needsUi ? { dom: true } : {}),
  });
  registerStubs(runner, c.handlers);
  return runner.runFlow(c.runFlowId!, { seed: c.seed, catalog });
}

describe('spec conformance', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('ships every published case file', () => {
    expect(allFiles.length).toBe(33);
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

    if (!c.runFlowId && !c.expect.catalogWarning) {
      it(`${c.id}: unexpected catalog-only case`, () => {
        throw new Error(`Unhandled catalog-only case ${c.id}`);
      });
      continue;
    }

    it(`${c.id}: ${c.description}`, async () => {
      const platform = 'web';
      const prepared = prepareCatalog(c.catalog, platform);
      const loaded = loadCatalog(prepared);
      if (c.expect.catalogWarning) {
        expect(loaded.warning).toBeTruthy();
      }

      if (
        c.expect.parsedExtensions &&
        typeof c.expect.parsedExtensions === 'object'
      ) {
        const parsed = c.expect.parsedExtensions as {
          flow?: string[];
          step?: string[];
        };
        const flow = loaded.catalog.flows[0]!;
        expect(Object.keys(flow.extensions ?? {}).sort()).toEqual(
          [...(parsed.flow ?? [])].sort(),
        );
        expect(Object.keys(flow.steps[0]!.extensions ?? {}).sort()).toEqual(
          [...(parsed.step ?? [])].sort(),
        );
      }

      if (!c.runFlowId) return;

      if (c.id === 'shared-flow-runflow') {
        const expanded = expandFlow(
          loaded.catalog.flows.find((f) => f.id === c.runFlowId)!,
          loaded.catalog,
        );
        expect(expanded.steps[0]!.id).toBe('call__greet');
      }

      let result = await runCase(c, loaded.catalog, platform);

      if (c.expect.sameSeedRepeat) {
        expect(c.seed).toBeTypeOf('number');
        const second = await runCase(c, loaded.catalog, platform);
        expect(mergedVars(second)).toEqual(mergedVars(result));
        result = second;
      }

      if (c.expect.stepOutcomes) {
        expect(result.steps.map((s) => s.outcome)).toEqual(
          c.expect.stepOutcomes,
        );
      }

      if (c.expect.flow === 'pass') {
        expect(result.status).toBe('pass');
      } else if (c.expect.flow === 'fail') {
        const failed = result.steps.some(
          (s) => s.outcome === 'failed' || s.outcome === 'blocked',
        );
        expect(failed || result.status === 'fail').toBe(true);
      }

      if (c.expect.errorContains) {
        const messages = [
          result.error ?? '',
          ...result.steps.map((s) => s.error ?? ''),
        ].join('\n');
        expect(messages).toContain(c.expect.errorContains);
      }

      if (c.expect.vars) {
        expect(mergedVars(result)).toEqual(c.expect.vars);
      }
    });
  }
});
