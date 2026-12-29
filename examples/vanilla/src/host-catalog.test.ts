import { afterEach, describe, expect, it } from 'vitest';
import { HOST_CATALOG_JSON, loadHostCatalog } from './host-catalog.js';
import { state } from './state.js';

afterEach(() => {
  state.labHostCatalog = true;
});

describe('loadHostCatalog', () => {
  it('returns null when the lab switch is off', async () => {
    state.labHostCatalog = false;
    await expect(loadHostCatalog()).resolves.toBeNull();
  });

  it('injects the Flutter host smoke pair after the catalog delay', async () => {
    const started = Date.now();
    const flows = await loadHostCatalog();
    expect(Date.now() - started).toBeGreaterThanOrEqual(350);
    expect(flows?.map((flow) => flow.id).sort()).toEqual(
      ['host_smoke', 'smoke'].sort(),
    );
    expect(HOST_CATALOG_JSON.flows).toHaveLength(2);
  });
});
