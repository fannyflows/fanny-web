import { describe, expect, it } from 'vitest';
import {
  InterpolationError,
  createRandom,
  interpolate,
  isWholeToken,
  tokensIn,
} from './index.js';

describe('interpolate', () => {
  it('keeps type for an exact-token string', () => {
    expect(
      interpolate('$vars.count', { vars: { count: 3 }, timestamp: '1' }),
    ).toBe(3);
  });

  it('stringifies tokens inside a longer string', () => {
    expect(
      interpolate('Hi $vars.name', { vars: { name: 'Ada' }, timestamp: '1' }),
    ).toBe('Hi Ada');
  });

  it('resolves $steps[N] and nested paths', () => {
    expect(
      interpolate('$steps[0].name', {
        steps: [{ name: 'Ada' }],
        timestamp: '1',
      }),
    ).toBe('Ada');
    expect(
      interpolate('$vars.user.name', {
        vars: { user: { name: 'Ada' } },
        timestamp: '1',
      }),
    ).toBe('Ada');
  });

  it('resolves $params', () => {
    expect(
      interpolate('Hi $params.who', { params: { who: 'Ada' }, timestamp: '1' }),
    ).toBe('Hi Ada');
  });

  it('resolves $today with offsets and fields', () => {
    const now = new Date(2024, 0, 15); // local Jan 15 2024
    expect(interpolate('$today', { now, timestamp: '1' })).toBe('2024-01-15');
    expect(interpolate('$today+2d', { now, timestamp: '1' })).toBe(
      '2024-01-17',
    );
    expect(interpolate('$today-1d.day', { now, timestamp: '1' })).toBe('14');
    expect(interpolate('$today.month', { now, timestamp: '1' })).toBe('1');
    expect(interpolate('$today.year', { now, timestamp: '1' })).toBe('2024');
    expect(interpolate('$today.iso', { now, timestamp: '1' })).toBe(
      '2024-01-15',
    );
  });

  it('resolves $timestamp', () => {
    expect(interpolate('$timestamp', { timestamp: '1700000000000' })).toBe(
      '1700000000000',
    );
  });

  it('fails on missing vars', () => {
    expect(() =>
      interpolate('$vars.missing', { vars: {}, timestamp: '1' }),
    ).toThrow(InterpolationError);
  });

  it('walks maps and lists', () => {
    const result = interpolate(
      { a: ['$vars.x', 1], b: '$vars.x' },
      { vars: { x: 'z' }, timestamp: '1' },
    );
    expect(result).toEqual({ a: ['z', 1], b: 'z' });
  });
});

describe('$random', () => {
  it('is reproducible from a seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    for (const name of [
      'uuid',
      'email',
      'int',
      'digits',
      'word',
      'name',
    ] as const) {
      expect(
        interpolate(`$random.${name}`, { random: a, timestamp: '1' }),
      ).toEqual(interpolate(`$random.${name}`, { random: b, timestamp: '1' }));
    }
  });

  it('draws documented shapes', () => {
    const random = createRandom(7);
    const uuid = interpolate('$random.uuid', { random, timestamp: '1' });
    const email = interpolate('$random.email', { random, timestamp: '1' });
    const int = interpolate('$random.int', { random, timestamp: '1' });
    const digits = interpolate('$random.digits', { random, timestamp: '1' });
    const word = interpolate('$random.word', { random, timestamp: '1' });
    const name = interpolate('$random.name', { random, timestamp: '1' });

    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(email).toMatch(/^[a-z]+[0-9]{4}@example\.com$/);
    expect(typeof int).toBe('number');
    expect(int).toBeGreaterThanOrEqual(0);
    expect(int).toBeLessThanOrEqual(999999);
    expect(digits).toMatch(/^[0-9]{6}$/);
    expect(word).toMatch(/^[a-z]+$/);
    expect(name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  });

  it('keeps number type for whole $random.int', () => {
    const random = createRandom(3);
    expect(typeof interpolate('$random.int', { random, timestamp: '1' })).toBe(
      'number',
    );
    const again = createRandom(3);
    expect(
      interpolate('n=$random.int', { random: again, timestamp: '1' }),
    ).toMatch(/^n=\d+$/);
  });

  it('rejects unknown $random names', () => {
    expect(() =>
      interpolate('$random.nope', { random: createRandom(1), timestamp: '1' }),
    ).toThrow(/uuid/);
  });
});

describe('token grammar', () => {
  it('stops a token at the first non-path character', () => {
    const found = tokensIn('user-$vars.id@x.com');
    expect(found).toHaveLength(1);
    expect(found[0]!.raw).toBe('$vars.id');
    expect(isWholeToken('$vars.id')).toBe(true);
    expect(isWholeToken('x$vars.id')).toBe(false);
  });
});
