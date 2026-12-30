/**
 * Playwright adapter for Fanny Flow Format 1.0.
 *
 * Import from `@fannyflows/web/playwright` in tests only. The adapter injects the
 * in-page runner for the duration of a Playwright run. It does not mount the
 * HUD and must not ship to end users.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from 'playwright';
import { loadCatalog } from '../catalog.js';
import { toJsonReport, toJunitReport } from '../reports.js';
import type { JsonReport } from '../reports.js';
import type { UiFlowPace } from '../pace.js';
import type { FlowRunResult } from '../runner/types.js';
import type { FannyCatalog, FannyFlow } from '../types.js';
import type { PlaywrightRunRequest } from './page-runtime.js';

declare global {
  interface Window {
    __fannyPlaywright?: {
      run: (request: PlaywrightRunRequest) => Promise<FlowRunResult>;
    };
  }
}

export type { JsonReport, JsonReportRun, JsonReportStep } from '../reports.js';
export type { FlowRunResult } from '../runner/types.js';
export type { FannyCatalog, FannyFlow } from '../types.js';
export { toJsonReport, toJunitReport } from '../reports.js';

export type RunFannyFlowOptions = {
  /** Catalog used for `ui.runFlow` and string flow ids. */
  catalog?: FannyCatalog | unknown;
  seed?: number;
  /** Default `fast`, for CI. */
  pace?: UiFlowPace;
  testIdAttribute?: string;
  /**
   * Accept `ui.confirm` and answer `ui.ask` with an empty string.
   * Default true. Set false to leave Playwright dialog handling to the test.
   */
  handleDialogs?: boolean;
};

export type FannyPlaywrightRun = {
  result: FlowRunResult;
  report: JsonReport;
  json: string;
  junit: string;
};

export type FannyPlaywrightCatalogRun = {
  results: FlowRunResult[];
  report: JsonReport;
  json: string;
  junit: string;
};

export type RunFannyCatalogOptions = RunFannyFlowOptions & {
  /** Include hidden flows and flows marked `excludeFromRunAll`. Default false. */
  includeAll?: boolean;
};

const prepared = new WeakSet<Page>();
const dialogPages = new WeakSet<Page>();

function runtimeSource(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, '..', 'playwright-page.global.js'),
    join(here, 'playwright-page.global.js'),
  ];
  for (const path of candidates) {
    try {
      return readFileSync(path, 'utf8');
    } catch {
      // Try the next published or local build path.
    }
  }
  throw new Error(
    'Missing playwright-page.global.js. Run `npm run build` before using @fannyflows/web/playwright.',
  );
}

function asCatalog(
  source: FannyCatalog | unknown | undefined,
): FannyCatalog | undefined {
  if (source == null) return undefined;
  return loadCatalog(source).catalog;
}

function wrapRun(result: FlowRunResult): FannyPlaywrightRun {
  const json = toJsonReport(result);
  return {
    result,
    report: JSON.parse(json) as JsonReport,
    json,
    junit: toJunitReport(result),
  };
}

function wrapCatalog(results: FlowRunResult[]): FannyPlaywrightCatalogRun {
  const json = toJsonReport(results);
  return {
    results,
    report: JSON.parse(json) as JsonReport,
    json,
    junit: toJunitReport(results),
  };
}

async function preparePage(
  page: Page,
  options: RunFannyFlowOptions,
): Promise<void> {
  if (options.handleDialogs !== false && !dialogPages.has(page)) {
    dialogPages.add(page);
    page.on('dialog', (dialog) => {
      void dialog.accept(dialog.type() === 'prompt' ? '' : undefined);
    });
  }

  if (!prepared.has(page)) {
    prepared.add(page);
    await page.exposeFunction(
      '__fannyPlaywrightScreenshot',
      async (name: string) => {
        const png = await page.screenshot({ type: 'png' });
        return {
          bytes: png.byteLength,
          dataUrl: `data:image/png;base64,${png.toString('base64')}`,
          name,
        };
      },
    );
  }

  const ready = await page.evaluate(
    () => typeof window.__fannyPlaywright?.run === 'function',
  );
  if (!ready) {
    await page.addScriptTag({ content: runtimeSource() });
  }
}

/** Load and validate a Format 1.0 catalog from a URL. */
export async function loadFannyCatalog(url: string): Promise<FannyCatalog> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load catalog from ${url} (${response.status})`);
  }
  return loadCatalog(await response.json()).catalog;
}

/**
 * Run one Format 1.0 flow against a Playwright page.
 * `flow` is a flow object or an id in `options.catalog`.
 */
export async function runFannyFlow(
  page: Page,
  flow: FannyFlow | string,
  options: RunFannyFlowOptions = {},
): Promise<FannyPlaywrightRun> {
  if (typeof flow === 'string' && options.catalog == null) {
    throw new Error('runFannyFlow needs options.catalog when flow is an id');
  }
  await preparePage(page, options);
  const catalog = asCatalog(options.catalog);
  const result = await page.evaluate(
    async (request) => {
      const runtime = window.__fannyPlaywright;
      if (!runtime)
        throw new Error('Fanny Playwright runtime is not installed');
      return runtime.run(request);
    },
    {
      flow,
      catalog,
      seed: options.seed,
      pace: options.pace ?? 'fast',
      testIdAttribute: options.testIdAttribute,
    },
  );
  return wrapRun(result);
}

/**
 * Run a catalog, or a catalog loaded from a URL, against a Playwright page.
 * Hidden flows and `excludeFromRunAll` flows are skipped unless `includeAll`.
 */
export async function runFannyCatalog(
  page: Page,
  catalogOrUrl: FannyCatalog | unknown | string,
  options: RunFannyCatalogOptions = {},
): Promise<FannyPlaywrightCatalogRun> {
  const catalog =
    typeof catalogOrUrl === 'string'
      ? await loadFannyCatalog(catalogOrUrl)
      : loadCatalog(catalogOrUrl).catalog;
  const flows = options.includeAll
    ? catalog.flows
    : catalog.flows.filter((flow) => !flow.hidden && !flow.excludeFromRunAll);

  const results: FlowRunResult[] = [];
  for (const flow of flows) {
    const run = await runFannyFlow(page, flow, { ...options, catalog });
    results.push(run.result);
    if (run.result.status !== 'pass') break;
  }
  return wrapCatalog(results);
}
