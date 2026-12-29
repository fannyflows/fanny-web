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
let hostSource: 'remote' | 'vendored' | null = null;

/** Ids that came from the host catalog load, for the runner Host badge. */
export function hostFlowIds(): Set<string> {
  if (!state.labHostCatalog || !hostFlows) return new Set();
  return new Set(hostFlows.map((flow) => flow.id));
}

export function hostCatalogSource(): 'remote' | 'vendored' | null {
  return state.labHostCatalog ? hostSource : null;
}

/**
 * Load the published Field desk catalog when the lab switch is on.
 * Offline or a bad response keeps the vendored copy.
 */
export async function refreshHostCatalog(): Promise<void> {
  if (!state.labHostCatalog) {
    hostFlows = null;
    hostSource = null;
    return;
  }
  const loaded = await loadHostCatalog(bundledFlows());
  hostFlows = loaded.flows;
  hostSource = loaded.source;
}

/** Bundled Field desk catalogs, with the host catalog merged when the lab switch is on. */
export function fieldDeskCatalog(): FannyCatalog {
  const byId = new Map(bundledFlows().map((flow) => [flow.id, flow]));
  if (state.labHostCatalog) {
    const host = hostFlows ?? bundledFlows();
    for (const flow of host) {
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
