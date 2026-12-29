import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFannyCatalog } from './index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadFannyCatalog', () => {
  it('loads and validates a catalog from a URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          flows: [
            {
              id: 'smoke',
              name: 'Smoke',
              steps: [{ id: 'ok', name: 'Ok', action: 'app.stamp' }],
            },
          ],
        }),
      })),
    );

    const catalog = await loadFannyCatalog('https://example.test/flows.json');
    expect(catalog.flows.map((flow) => flow.id)).toEqual(['smoke']);
  });

  it('fails when the catalog URL cannot be read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 404,
      })),
    );

    await expect(
      loadFannyCatalog('https://example.test/missing.json'),
    ).rejects.toThrow('404');
  });
});
