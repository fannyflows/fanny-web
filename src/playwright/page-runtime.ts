/**
 * In-page runtime injected by `@fannyflows/web/playwright`.
 * Reuses the existing runner and DOM driver. No HUD.
 */
import { loadCatalog } from '../catalog.js';
import { createRunner } from '../runner/runner.js';
import type { FannyRunner } from '../runner/runner.js';
import type { FlowRunResult } from '../runner/types.js';
import type { UiFlowPace } from '../pace.js';
import type { FannyCatalog, FannyFlow } from '../types.js';

export type PlaywrightPageHost = {
  registerActions?: (runner: FannyRunner) => void;
  resolveL10n?: (key: string) => string | undefined;
  reset?: () => void;
};

export type PlaywrightRunRequest = {
  flow: string | FannyFlow;
  catalog?: FannyCatalog;
  seed?: number;
  pace?: UiFlowPace;
  testIdAttribute?: string;
};

type ScreenshotFn = (name: string) => Promise<{
  bytes: number;
  dataUrl?: string;
}>;

declare global {
  interface Window {
    __fannyPlaywright?: {
      run: (request: PlaywrightRunRequest) => Promise<FlowRunResult>;
    };
    __fannyPlaywrightScreenshot?: ScreenshotFn;
    fannyPlaywrightHost?: PlaywrightPageHost;
  }
}

async function run(request: PlaywrightRunRequest): Promise<FlowRunResult> {
  const host = window.fannyPlaywrightHost;
  host?.reset?.();

  const catalog = request.catalog
    ? loadCatalog(request.catalog).catalog
    : undefined;

  const runner = createRunner({
    enabled: true,
    catalog,
    pace: request.pace ?? 'fast',
    dom: {
      testIdAttribute: request.testIdAttribute,
      resolveL10n: host?.resolveL10n,
      captureScreenshot: async ({ name }) => {
        const capture = window.__fannyPlaywrightScreenshot;
        if (!capture) {
          throw new Error('Playwright screenshot binding is missing');
        }
        return capture(name);
      },
    },
  });
  host?.registerActions?.(runner);
  return runner.runFlow(request.flow, {
    catalog,
    seed: request.seed,
    pace: request.pace ?? 'fast',
  });
}

window.__fannyPlaywright = { run };
