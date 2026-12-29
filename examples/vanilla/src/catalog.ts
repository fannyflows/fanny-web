import {
  loadCatalog,
  type FannyCatalog,
  type FannyFlow,
} from '../../../src/index.js';
import { loadHostCatalog } from './host-catalog.js';
import { state } from './state.js';

const files = import.meta.glob('../flows/dev_flows/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, { flows: FannyCatalog['flows'] }>;

export const VENDORED_FLOW_FILES = Object.keys(files).sort();

function bundledFlows(): FannyCatalog['flows'] {
  const flows: FannyCatalog['flows'] = [];
  for (const path of VENDORED_FLOW_FILES) {
    flows.push(...(files[path]?.flows ?? []));
  }
  return flows;
}

let hostFlows: FannyFlow[] | null = null;

/** Ids that came from the host catalog load, for the runner Host badge. */
export function hostFlowIds(): Set<string> {
  if (!state.labHostCatalog || !hostFlows) return new Set();
  return new Set(hostFlows.map((flow) => flow.id));
}

/**
 * Load the host catalog when the lab switch is on. Matches Flutter
 * `FannyAssets.extraCatalog` (400ms, then smoke + host_smoke).
 */
export async function refreshHostCatalog(): Promise<void> {
  hostFlows = await loadHostCatalog();
}

/** Bundled Field desk catalogs, with the host catalog merged when the lab switch is on. */
export function fieldDeskCatalog(): FannyCatalog {
  const byId = new Map(bundledFlows().map((flow) => [flow.id, flow]));
  if (state.labHostCatalog && hostFlows) {
    for (const flow of hostFlows) {
      byId.set(flow.id, flow);
    }
  }
  return loadCatalog({ flows: [...byId.values()] }).catalog;
}

export function runAllFlows(catalog: FannyCatalog) {
  return catalog.flows.filter(
    (flow) => !flow.hidden && !flow.excludeFromRunAll,
  );
}
