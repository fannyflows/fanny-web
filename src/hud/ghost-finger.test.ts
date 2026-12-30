import { describe, expect, it } from 'vitest';
import { ghostFingerActive } from './ghost-finger.js';

describe('ghostFingerActive', () => {
  it('is on for Demo, Follow when enabled, and off for Fast', () => {
    expect(ghostFingerActive('demo', false)).toBe(true);
    expect(ghostFingerActive('demo', true)).toBe(true);
    expect(ghostFingerActive('follow', true)).toBe(true);
    expect(ghostFingerActive('follow', false)).toBe(false);
    expect(ghostFingerActive('fast', true)).toBe(false);
    expect(ghostFingerActive('fast', false)).toBe(false);
  });
});
