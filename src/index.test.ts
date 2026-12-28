import { describe, expect, it } from 'vitest';
import { createFannyWeb, FANNY_FLOW_FORMAT_VERSION } from './index.js';

describe('fanny-web public entry', () => {
  it('exports Fanny Flow Format 1.0', () => {
    expect(FANNY_FLOW_FORMAT_VERSION).toBe('1.0');
  });

  it('creates a typed host stub', () => {
    const host = createFannyWeb({ enabled: true });

    expect(host.formatVersion).toBe(FANNY_FLOW_FORMAT_VERSION);
    expect(host.enabled).toBe(true);
  });
});
