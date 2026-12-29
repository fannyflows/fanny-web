import {
  createHud,
  createRunner,
  loadCatalog,
  type FannyHud,
  type FlowRunResult,
} from '../../../src/index.js';
import { mountApp } from './app.js';
import catalogJson from '../flows/catalog.json';

export type ExampleRunReport = {
  results: FlowRunResult[];
};

let hud: FannyHud | undefined;

function exampleHud(): FannyHud {
  hud ??= createHud({ enabled: true });
  return hud;
}

/** Pause the example HUD before or during a sample run. */
export function pauseExampleHud(): void {
  exampleHud().pause();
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
    dom: true,
    hooks: overlay.hooks,
  });
  // One `run()` session so Stop aborts the whole batch, not only the
  // current flow.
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
