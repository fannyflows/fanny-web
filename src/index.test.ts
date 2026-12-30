import { describe, expect, it } from 'vitest';
import {
  createFannyWeb,
  FANNY_FLOW_FORMAT_VERSION,
  FANNY_SCHEMA_URL,
  MAX_RUN_FLOW_DEPTH,
  loadCatalog,
  validateCatalog,
} from './index.js';

describe('@fannyflows/web public entry', () => {
  it('exports Fanny Flow Format 1.0 constants', () => {
    expect(FANNY_FLOW_FORMAT_VERSION).toBe('1.0');
    expect(FANNY_SCHEMA_URL).toBe('https://fannyflows.dev/schema/1.0.json');
    expect(MAX_RUN_FLOW_DEPTH).toBe(5);
  });

  it('creates a typed host stub', () => {
    const host = createFannyWeb({ enabled: true });

    expect(host.formatVersion).toBe(FANNY_FLOW_FORMAT_VERSION);
    expect(host.enabled).toBe(true);
  });

  it('loads a minimal catalog through the public API', () => {
    const { catalog, version } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    expect(version).toBe('1.0');
    expect(catalog.flows[0]!.id).toBe('main');
    expect(validateCatalog(catalog)).toEqual([]);
  });
});
