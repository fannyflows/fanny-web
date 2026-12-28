import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from '../catalog.js';
import { createRunner } from './runner.js';

describe('createRunner', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses to run when disabled', async () => {
    const runner = createRunner({ enabled: false });
    await expect(
      runner.runFlow({
        id: 'main',
        name: 'Main',
        description: '',
        domain: 'general',
        layer: 'mw',
        mutates: false,
        excludeFromRunAll: false,
        hidden: false,
        tags: [],
        steps: [
          {
            id: 'ok',
            name: 'Ok',
            action: 'test.ok',
            params: {},
            extract: {},
            require: [],
            expect: [],
            continueOnFail: false,
            alwaysRun: false,
            retry: 0,
          },
        ],
      }),
    ).rejects.toThrow(/disabled/i);
  });

  it('runs a simple handler and passes', async () => {
    const runner = createRunner({ enabled: true });
    runner.registerAction('test.ok', async () => ({ status: 'ok' }));
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(result.steps.map((s) => s.outcome)).toEqual(['success']);
  });

  it('records flaky after a successful retry', async () => {
    const runner = createRunner({ enabled: true });
    let failuresLeft = 1;
    runner.registerAction('test.flaky', async () => {
      if (failuresLeft > 0) {
        failuresLeft--;
        throw new Error('once');
      }
      return { ok: true };
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            { id: 'flaky', name: 'Flaky', action: 'test.flaky', retry: 1 },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(result.steps.map((s) => s.outcome)).toEqual(['flaky']);
  });

  it('fails ui.* actions as not available', async () => {
    const runner = createRunner({ enabled: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { text: 'Go' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('fail');
    expect(result.steps[0]!.outcome).toBe('failed');
    expect(result.steps[0]!.error).toMatch(/not available/i);
  });

  it('confirms mutating actions', async () => {
    const runner = createRunner({
      enabled: true,
      confirmMutatingAction: async () => false,
    });
    runner.registerAction('app.write', async () => ({ ok: true }), {
      mutates: true,
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'w', name: 'Write', action: 'app.write' }],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('fail');
    expect(result.error).toMatch(/not confirmed/i);
  });

  it('honours AbortSignal between steps and drains alwaysRun', async () => {
    const runner = createRunner({ enabled: true });
    const controller = new AbortController();
    let cleanup = false;
    runner.registerAction('test.ok', async () => {
      controller.abort();
      return { ok: true };
    });
    runner.registerAction('test.shouldSkip', async () => {
      throw new Error('should not run');
    });
    runner.registerAction('test.cleanup', async () => {
      cleanup = true;
      return { cleaned: true };
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            { id: 'ok', name: 'Ok', action: 'test.ok' },
            { id: 'next', name: 'Next', action: 'test.shouldSkip' },
            {
              id: 'cleanup',
              name: 'Cleanup',
              action: 'test.cleanup',
              alwaysRun: true,
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', {
      catalog,
      signal: controller.signal,
    });
    expect(cleanup).toBe(true);
    expect(result.status).toBe('cancelled');
    expect(result.steps.map((s) => s.outcome)).toEqual([
      'success',
      'skipped',
      'success',
    ]);
  });

  it('enforces step timeouts with fake timers', async () => {
    vi.useFakeTimers();
    const runner = createRunner({ enabled: true });
    runner.registerAction('test.hang', () => new Promise(() => {}));
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'hang',
              name: 'Hang',
              action: 'test.hang',
              timeoutSeconds: 0.05,
            },
          ],
        },
      ],
    });
    const pending = runner.runFlow('main', { catalog });
    await vi.advanceTimersByTimeAsync(60);
    const result = await pending;
    expect(result.status).toBe('fail');
    expect(result.error).toMatch(/did not return/i);
  });

  it('emits hooks', async () => {
    const starts: string[] = [];
    const ends: string[] = [];
    let flowEnded = false;
    const runner = createRunner({
      enabled: true,
      hooks: {
        onStepStart: (e) => starts.push(e.step.id),
        onStepEnd: (e) => ends.push(e.result.outcome),
        onFlowEnd: () => {
          flowEnded = true;
        },
      },
    });
    runner.registerAction('test.ok', async () => ({ ok: true }));
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    await runner.runFlow('main', { catalog });
    expect(starts).toEqual(['ok']);
    expect(ends).toEqual(['success']);
    expect(flowEnded).toBe(true);
  });
});
