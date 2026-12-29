import { loadCatalog, type FannyFlow } from '../../../src/index.js';

/** Published Field desk catalog. The vendored copy is the offline fallback. */
export const HOST_CATALOG_INDEX =
  'https://fannyflows.dev/flows/field-desk/v1/index.json';

const HOST_CATALOG_BASE = 'https://fannyflows.dev/flows/field-desk/v1';

type IndexEntry = { file: string; sha256: string };

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchPublishedFlows(): Promise<FannyFlow[]> {
  const indexResponse = await fetch(HOST_CATALOG_INDEX, {
    signal: AbortSignal.timeout(8000),
  });
  if (!indexResponse.ok) {
    throw new Error(`HTTP ${indexResponse.status} from ${HOST_CATALOG_INDEX}`);
  }
  const index = (await indexResponse.json()) as { flows?: IndexEntry[] };
  if (!Array.isArray(index.flows) || index.flows.length === 0) {
    throw new Error('Published catalog index has no flows.');
  }
  const loaded = await Promise.all(
    index.flows.map(async (entry) => {
      if (!entry?.file || entry.file.includes('/') || !entry.sha256) {
        throw new Error('Published catalog index entry is incomplete.');
      }
      const url = `${HOST_CATALOG_BASE}/${entry.file}`;
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      const bytes = await response.arrayBuffer();
      const digest = await sha256Hex(bytes);
      if (digest !== entry.sha256.toLowerCase()) {
        throw new Error(`sha256 mismatch for ${entry.file}`);
      }
      return loadCatalog(JSON.parse(new TextDecoder().decode(bytes))).catalog
        .flows;
    }),
  );
  return loaded.flat();
}

/**
 * Load the host catalog from the published index.
 * Network, HTTP, or checksum failure returns `fallback`.
 */
export async function loadHostCatalog(
  fallback: FannyFlow[],
): Promise<{ flows: FannyFlow[]; source: 'remote' | 'vendored' }> {
  try {
    return { flows: await fetchPublishedFlows(), source: 'remote' };
  } catch {
    return { flows: fallback, source: 'vendored' };
  }
}
