import { describe, expect, it } from 'vitest';
import { diffOutlines } from '../src/outline-diff.js';

describe('outline diff', () => {
  it('marks added rows', () => {
    const diff = diffOutlines(
      ['key=home type=Scaffold'],
      ['key=home type=Scaffold', 'key=save type=ElevatedButton text="Save"'],
    );
    expect(diff.added).toBe(1);
    expect(diff.entries[0]?.mark).toBe('+');
  });

  it('marks removed rows', () => {
    const diff = diffOutlines(
      ['key=home type=Scaffold', 'key=save type=ElevatedButton text="Save"'],
      ['key=home type=Scaffold'],
    );
    expect(diff.removed).toBe(1);
    expect(diff.entries[0]?.mark).toBe('-');
  });

  it('marks changed rows with the same key', () => {
    const diff = diffOutlines(
      ['key=email type=TextField text="Ada"'],
      ['key=email type=TextField text="Grace"'],
    );
    expect(diff.changed).toBe(1);
    expect(diff.entries[0]?.mark).toBe('~');
  });
});
