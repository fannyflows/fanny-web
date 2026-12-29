import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadHostCatalog } from './host-catalog.js';
import type { FannyFlow } from '../../../src/index.js';

const fallback = [{ id: 'smoke' }] as FannyFlow[];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadHostCatalog', () => {
  it('falls back to the vendored copy when the published index is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    const loaded = await loadHostCatalog(fallback);
    expect(loaded.source).toBe('vendored');
    expect(loaded.flows).toBe(fallback);
  });

  it('falls back when a published file does not match its index sha256', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).endsWith('index.json')) {
          return {
            ok: true,
            json: async () => ({
              flows: [{ file: 'smoke.json', sha256: '0'.repeat(64) }],
            }),
          };
        }
        const body = new TextEncoder().encode('{"flows":[]}');
        return {
          ok: true,
          arrayBuffer: async () => body.buffer,
        };
      }),
    );
    const loaded = await loadHostCatalog(fallback);
    expect(loaded.source).toBe('vendored');
    expect(loaded.flows).toBe(fallback);
  });
});
