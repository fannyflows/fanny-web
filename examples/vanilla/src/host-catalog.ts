import { loadCatalog, type FannyFlow } from '../../../src/index.js';
import { state } from './state.js';

/**
 * In-memory host catalog matching Flutter `loadHostCatalog` when
 * `FANNY_CATALOG_URL` is unset: a short delay, then `smoke` (same id,
 * Host badge) plus `host_smoke` (host-only).
 */
export const HOST_CATALOG_JSON = {
  flows: [
    {
      id: 'smoke',
      name: 'Smoke · host',
      layer: 'ui',
      domain: 'general',
      tags: ['smoke', 'p0'],
      description:
        'Host copy of the asset smoke flow. Same id, so it replaces ' +
        'the bundled one and shows the Host badge.',
      steps: [
        { id: 'reset', name: 'Reset board', action: 'app.resetBoard' },
        {
          id: 'sign_in',
          name: 'Sign in',
          action: 'ui.runFlow',
          params: { flowId: 'sign_in' },
        },
        {
          id: 'open_dashboard',
          name: 'Open Dashboard',
          action: 'ui.tap',
          params: { key: 'navDashboard' },
        },
        {
          id: 'read_open',
          name: 'Read open count',
          action: 'ui.readText',
          params: { key: 'metricOpen' },
          extract: { open: 'text' },
          expect: [{ path: 'text', notEmpty: true }],
        },
        {
          id: 'stamp',
          name: 'Stamp the host run',
          action: 'app.stamp',
          params: { label: 'host-smoke' },
          expect: [{ path: 'stamp', contains: 'host-smoke' }],
        },
      ],
    },
    {
      id: 'host_smoke',
      name: 'Host only smoke',
      layer: 'ui',
      domain: 'general',
      tags: ['smoke'],
      description:
        'Only exists in the host catalog: counts jobs, then opens Inbox.',
      steps: [
        {
          id: 'metrics',
          name: 'Read metrics',
          action: 'app.metrics',
          expect: [{ path: 'open', min: 1 }],
        },
        {
          id: 'open_inbox',
          name: 'Open Inbox',
          action: 'ui.tap',
          params: { key: 'navInbox' },
        },
        {
          id: 'wait_count',
          name: 'Wait for the inbox count',
          action: 'ui.waitFor',
          params: { key: 'inboxCount', visible: true },
        },
      ],
    },
  ],
};

/** Catalog the host owns, handed to the runner when the lab switch is on. */
export async function loadHostCatalog(): Promise<FannyFlow[] | null> {
  if (!state.labHostCatalog) return null;
  await new Promise((resolve) => setTimeout(resolve, 400));
  return loadCatalog(HOST_CATALOG_JSON).catalog.flows;
}
