import { describe, expect, it, vi } from 'vitest';
import { demoNarration, paceDelay, paceTimings } from './pace.js';

describe('paceTimings', () => {
  it('matches Flutter fast defaults', () => {
    expect(paceTimings('fast')).toEqual({
      highlightLeadInMs: 0,
      highlightFadeOutMs: 80,
      ensureVisibleMs: 0,
      actionDwellMs: 0,
      typeCharIntervalMs: 0,
    });
  });

  it('matches Flutter follow defaults', () => {
    expect(paceTimings('follow')).toEqual({
      highlightLeadInMs: 160,
      highlightFadeOutMs: 140,
      ensureVisibleMs: 200,
      actionDwellMs: 0,
      typeCharIntervalMs: 0,
    });
  });

  it('matches Flutter demo defaults', () => {
    expect(paceTimings('demo')).toEqual({
      highlightLeadInMs: 280,
      highlightFadeOutMs: 200,
      ensureVisibleMs: 480,
      actionDwellMs: 700,
      typeCharIntervalMs: 40,
    });
  });

  it('applies overrides for tests', () => {
    expect(
      paceTimings('demo', { typeCharIntervalMs: 1, actionDwellMs: 2 }),
    ).toMatchObject({
      highlightLeadInMs: 280,
      typeCharIntervalMs: 1,
      actionDwellMs: 2,
    });
  });
});

describe('demoNarration', () => {
  it('prefers caption, then name, then action', () => {
    expect(
      demoNarration({
        caption: ' Type email ',
        name: 'Email',
        action: 'ui.enterText',
      }),
    ).toBe('Type email');
    expect(demoNarration({ name: 'Email', action: 'ui.enterText' })).toBe(
      'Email',
    );
    expect(demoNarration({ name: '  ', action: 'ui.tap' })).toBe('ui.tap');
  });
});

describe('paceDelay', () => {
  it('resolves immediately for zero', async () => {
    const start = Date.now();
    await paceDelay(0);
    expect(Date.now() - start).toBeLessThan(30);
  });

  it('waits the requested duration', async () => {
    const start = Date.now();
    await paceDelay(40);
    expect(Date.now() - start).toBeGreaterThanOrEqual(35);
  });

  it('aborts during the delay', async () => {
    const controller = new AbortController();
    const pending = paceDelay(500, { signal: controller.signal });
    await new Promise((r) => setTimeout(r, 10));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('calls the pause gate while waiting', async () => {
    const gate = vi.fn(async () => {});
    const controller = new AbortController();
    await paceDelay(60, { signal: controller.signal, gate });
    expect(gate.mock.calls.length).toBeGreaterThan(0);
  });
});
