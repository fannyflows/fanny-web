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
  const results: FlowRunResult[] = [];
  for (const flow of catalog.flows) {
    mountApp(root);
    results.push(
      await overlay.run((signal) =>
        runner.runFlow(flow.id, { catalog, signal }),
      ),
    );
  }
  return { results };
}
