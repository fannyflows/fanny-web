import {
  createHud,
  createRunner,
  loadCatalog,
  type FannyHud,
  type FlowRunResult,
  type PaceTimings,
  type UiFlowPace,
} from '../../../src/index.js';
import { mountApp } from './app.js';
import { isDemoBuild } from './fanny-flag.js';
import catalogJson from '../flows/catalog.json';

export type ExampleRunReport = {
  results: FlowRunResult[];
};

let hud: FannyHud | undefined;

/** Short follow/demo timings for e2e; the static demo keeps Flutter timings. */
const E2E_PACE_TIMINGS: Partial<PaceTimings> = {
  highlightLeadInMs: 40,
  highlightFadeOutMs: 20,
  ensureVisibleMs: 0,
  actionDwellMs: 40,
  typeCharIntervalMs: 5,
};

function shortTimings(): Partial<PaceTimings> | undefined {
  // Only the Vite example (e2e) needs short follow/demo delays.
  if (isDemoBuild()) return undefined;
  return E2E_PACE_TIMINGS;
}

function exampleHud(): FannyHud {
  if (!hud) {
    const demo = isDemoBuild();
    hud = createHud({
      enabled: true,
      pace: demo ? 'demo' : 'fast',
      paceControl: true,
      paceTimings: shortTimings(),
    });
  }
  return hud;
}

/** Pause the example HUD before or during a sample run. */
export function pauseExampleHud(): void {
  exampleHud().pause();
}

/** Set the example HUD pace (Follow / Fast / Demo). */
export function setExamplePace(pace: UiFlowPace): void {
  exampleHud().setPace(pace);
}

/** Run every sample flow from a fresh login screen. */
export async function runSampleFlows(): Promise<ExampleRunReport> {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app');
  const { catalog } = loadCatalog(catalogJson);
  const overlay = exampleHud();
  const runner = createRunner({
    enabled: true,
    catalog,
    pace: () => overlay.pace,
    // Fast keeps zero delays; follow/demo use short e2e overrides when set.
    paceTimings: shortTimings(),
    paceGate: (signal) => overlay.waitPaceGate(signal),
    dom: true,
    hooks: overlay.hooks,
  });
  // One `run()` session so Stop aborts the whole batch, not only the
  // current flow. Demo pace + demoLoop (when set) can restart the batch.
  return overlay.run(async (signal) => {
    const results: FlowRunResult[] = [];
    for (const flow of catalog.flows) {
      if (signal.aborted) break;
      mountApp(root);
      const result = await runner.runFlow(flow.id, { catalog, signal });
      results.push(result);
      if (signal.aborted || result.status === 'cancelled') break;
    }
    return { results };
  });
}
