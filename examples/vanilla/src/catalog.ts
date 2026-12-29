import { loadCatalog, type FannyCatalog } from '../../../src/index.js';
import { HOST_CATALOG } from './data.js';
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

/** Bundled Field desk catalogs, with the host catalog merged when the lab switch is on. */
export function fieldDeskCatalog(): FannyCatalog {
  const byId = new Map(bundledFlows().map((flow) => [flow.id, flow]));
  if (state.labHostCatalog) {
    const host = loadCatalog(HOST_CATALOG).catalog;
    for (const flow of host.flows) {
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
