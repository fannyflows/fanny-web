import { describe, expect, it } from 'vitest';
import { isDemoBuild, isFannyEnabled } from './fanny-flag.js';

describe('example Fanny flag', () => {
  it('stays off in a production build unless the query flag is set', () => {
    expect(isFannyEnabled('', false, false)).toBe(false);
    expect(isFannyEnabled('?fanny=1', false, false)).toBe(true);
    expect(isFannyEnabled('?fanny=0', true, false)).toBe(false);
  });

  it('turns Fanny on for the demo build', () => {
    expect(isFannyEnabled('', false, true)).toBe(true);
    expect(isFannyEnabled('?fanny=0', false, true)).toBe(false);
    expect(isDemoBuild('demo')).toBe(true);
    expect(isDemoBuild('production')).toBe(false);
  });
});
