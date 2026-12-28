import {
  createRunner,
  loadCatalog,
  type FlowRunResult,
} from '../../../src/index.js';
import { mountApp } from './app.js';
import catalogJson from '../flows/catalog.json';

export type ExampleRunReport = {
  results: FlowRunResult[];
};

/** Run every sample flow from a fresh login screen. */
export async function runSampleFlows(): Promise<ExampleRunReport> {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app');
  const { catalog } = loadCatalog(catalogJson);
  const runner = createRunner({
    enabled: true,
    catalog,
    dom: true,
  });
  const results: FlowRunResult[] = [];
  for (const flow of catalog.flows) {
    mountApp(root);
    results.push(await runner.runFlow(flow.id, { catalog }));
  }
  return { results };
}
