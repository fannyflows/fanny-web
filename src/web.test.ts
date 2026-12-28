import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEST_ID_ATTRIBUTE,
  DEFAULT_WEB_FINDER_CONFIG,
  FLUTTER_ONLY_FINDER_KEYS,
  WEB_RUNTIME_MAPPING,
  isFlutterOnlyFinderKey,
} from './web.js';

describe('web runtime mapping constants', () => {
  it('defaults identifier to data-testid', () => {
    expect(DEFAULT_TEST_ID_ATTRIBUTE).toBe('data-testid');
    expect(DEFAULT_WEB_FINDER_CONFIG.testIdAttribute).toBe('data-testid');
    expect(WEB_RUNTIME_MAPPING.identifierAttribute).toBe('data-testid');
  });

  it('lists Flutter-only finder keys as unsupported on web', () => {
    expect(FLUTTER_ONLY_FINDER_KEYS).toContain('key');
    expect(FLUTTER_ONLY_FINDER_KEYS).toContain('type');
    expect(isFlutterOnlyFinderKey('key')).toBe(true);
    expect(isFlutterOnlyFinderKey('identifier')).toBe(false);
    expect(WEB_RUNTIME_MAPPING.flutterOnlyStatus).toBe('unsupported');
  });
});
