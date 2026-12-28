import { describe, expect, it } from 'vitest';
import {
  applyExtract,
  evaluateAssertions,
  evaluateExpect,
  evaluateRequire,
  extractFields,
} from './index.js';

describe('evaluateRequire / evaluateExpect', () => {
  it('blocks when require equals fails', () => {
    const failure = evaluateRequire(
      [
        {
          path: '$vars.ready',
          equals: true,
          message: 'Not ready',
        },
      ],
      { vars: { ready: false } },
    );
    expect(failure?.message).toBe('Not ready');
  });

  it('treats a missing require path as a failed rule', () => {
    const failure = evaluateRequire(
      [{ path: '$vars.ready', equals: true, message: 'Not ready' }],
      { vars: {} },
    );
    expect(failure?.message).toBe('Not ready');
  });

  it('fails expect with custom message', () => {
    const failure = evaluateExpect(
      [
        {
          path: 'status',
          equals: 'ready',
          message: 'Status mismatch',
        },
      ],
      { status: 'pending' },
    );
    expect(failure?.message).toBe('Status mismatch');
  });

  it('supports notEmpty, min, max, oneOf, contains, matches, notEquals', () => {
    expect(
      evaluateExpect([{ path: 'v', notEmpty: true }], { v: '' })?.message,
    ).toMatch(/empty/);
    expect(
      evaluateExpect([{ path: 'v', notEmpty: true }], { v: '   ' })?.message,
    ).toMatch(/empty/);
    expect(
      evaluateExpect([{ path: 'v', notEmpty: true }], { v: null })?.message,
    ).toMatch(/empty/);
    expect(
      evaluateExpect([{ path: 'n', notEmpty: true }], { n: 0 }),
    ).toBeNull();
    expect(
      evaluateExpect([{ path: 'f', notEmpty: true }], { f: false }),
    ).toBeNull();

    expect(evaluateExpect([{ path: 'n', min: 3 }], { n: 2 })?.message).toMatch(
      />=/,
    );

    expect(evaluateExpect([{ path: 'n', max: 3 }], { n: 4 })?.message).toMatch(
      /<=/,
    );

    expect(
      evaluateExpect([{ path: 's', oneOf: ['a', 'b'] }], { s: 'c' })?.message,
    ).toMatch(/one of/);

    expect(
      evaluateExpect([{ path: 's', contains: 'Ada' }], { s: 'Hi Bob' })
        ?.message,
    ).toMatch(/contain/);

    expect(
      evaluateExpect([{ path: 'list', contains: 'Ada' }], {
        list: ['Ada', 'Bob'],
      }),
    ).toBeNull();

    expect(
      evaluateExpect([{ path: 's', matches: '^A' }], { s: 'Bob' })?.message,
    ).toMatch(/match/);

    expect(
      evaluateExpect([{ path: 's', notEquals: 'x' }], { s: 'x' })?.message,
    ).toMatch(/!=/);
  });

  it('reports unparsable matches patterns', () => {
    const failure = evaluateExpect([{ path: 's', matches: '(' }], { s: 'a' });
    expect(failure?.message).toMatch(/regular expression/);
  });

  it('routes through evaluateAssertions', () => {
    expect(
      evaluateAssertions([{ path: 'status', equals: 'ok' }], {
        kind: 'expect',
        result: { status: 'ok' },
      }),
    ).toBeNull();

    expect(
      evaluateAssertions([{ path: '$vars.x', equals: 1 }], {
        kind: 'require',
        vars: { x: 1 },
      }),
    ).toBeNull();
  });
});

describe('extract', () => {
  it('reads paths from the step result', () => {
    expect(
      extractFields(
        { value: 'Ada', nested: { n: 1 } },
        { name: 'value', n: 'nested.n' },
      ),
    ).toEqual({ name: 'Ada', n: 1 });
  });

  it('does not store null extracted values', () => {
    const vars: Record<string, unknown> = { keep: true };
    applyExtract(vars, extractFields({ value: null }, { name: 'value' }));
    expect(vars).toEqual({ keep: true });
    applyExtract(vars, extractFields({ value: 'Ada' }, { name: 'value' }));
    expect(vars).toEqual({ keep: true, name: 'Ada' });
  });
});
