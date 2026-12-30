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

  it('fails ui.* actions as not available without a DOM driver', async () => {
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
    const controller = new AbortController();
    const runner = createRunner({
      enabled: true,
      hooks: {
        onStepEnd: (e) => {
          if (e.step.id === 'ok') controller.abort();
        },
      },
    });
    let cleanup = false;
    runner.registerAction('test.ok', async () => ({ ok: true }));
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

  it('lets continueOnFail finish as pass and skips retry on that step', async () => {
    const runner = createRunner({ enabled: true });
    let attempts = 0;
    runner.registerAction('test.boom', async () => {
      attempts++;
      throw new Error('soft fail');
    });
    runner.registerAction('test.kept', async () => ({ kept: true }));
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'soft',
              name: 'Soft',
              action: 'test.boom',
              continueOnFail: true,
              retry: 3,
            },
            { id: 'after', name: 'After', action: 'test.kept' },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(attempts).toBe(1);
    expect(result.status).toBe('pass');
    expect(result.steps.map((s) => s.outcome)).toEqual(['failed', 'success']);
  });

  it('blocks on require before when and does not retry', async () => {
    const runner = createRunner({ enabled: true });
    let actionRuns = 0;
    runner.registerAction('test.gate', async () => {
      actionRuns++;
      return {};
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'gate',
              name: 'Gate',
              action: 'test.gate',
              retry: 2,
              require: [{ path: '$vars.ready', equals: true }],
              when: { platform: 'web' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(actionRuns).toBe(0);
    expect(result.steps[0]!.attempt).toBe(0);
    expect(result.status).toBe('fail');
    expect(result.steps[0]!.outcome).toBe('blocked');
  });

  it('fails the flow when expansion fails', async () => {
    const runner = createRunner({ enabled: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'call',
              name: 'Call',
              action: 'ui.runFlow',
              params: { flowId: 'missing' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('fail');
    expect(result.steps).toEqual([]);
    expect(result.error).toMatch(/Unknown flowId/i);
  });

  it('interrupts an in-flight wait, skips it, and drains alwaysRun despite cleanup errors', async () => {
    document.body.replaceChildren();
    const runner = createRunner({
      enabled: true,
      dom: { pollInterval: 20, defaultTimeout: 5 },
    });
    const controller = new AbortController();
    const order: string[] = [];
    runner.registerAction('test.cleanupFail', async () => {
      order.push('cleanupFail');
      throw new Error('cleanup boom');
    });
    runner.registerAction('test.cleanupOk', async () => {
      order.push('cleanupOk');
      return { ok: true };
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'wait',
              name: 'Wait',
              action: 'ui.waitFor',
              params: { text: 'Never', timeoutSeconds: 5 },
            },
            { id: 'skipme', name: 'Skip', action: 'test.cleanupOk' },
            {
              id: 'c1',
              name: 'Cleanup fail',
              action: 'test.cleanupFail',
              alwaysRun: true,
            },
            {
              id: 'c2',
              name: 'Cleanup ok',
              action: 'test.cleanupOk',
              alwaysRun: true,
            },
          ],
        },
      ],
    });
    const pending = runner.runFlow('main', {
      catalog,
      signal: controller.signal,
    });
    await new Promise((r) => setTimeout(r, 40));
    controller.abort();
    const result = await pending;
    expect(result.status).toBe('cancelled');
    expect(result.steps.map((s) => s.outcome)).toEqual([
      'skipped',
      'skipped',
      'failed',
      'success',
    ]);
    expect(order).toEqual(['cleanupFail', 'cleanupOk']);
  });

  it('emits hooks', async () => {
    const starts: string[] = [];
    const ends: string[] = [];
    let flowEnded = false;
    const runner = createRunner({
      enabled: true,
      hooks: {
        onStepStart: (e) => {
          starts.push(e.step.id);
        },
        onStepEnd: (e) => {
          ends.push(e.result.outcome);
        },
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

  it('resumes from a failed step and keeps earlier extracts', async () => {
    const runner = createRunner({ enabled: true });
    let attempts = 0;
    runner.registerAction('test.stamp', async () => ({ title: 'Oak desk' }));
    runner.registerAction('test.gate', async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('blocked once');
      return { ok: true };
    });
    runner.registerAction('test.read', async (_params, ctx) => ({
      title: ctx.vars.title,
    }));
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'stamp',
              name: 'Stamp',
              action: 'test.stamp',
              extract: { title: 'title' },
            },
            { id: 'gate', name: 'Gate', action: 'test.gate' },
            { id: 'read', name: 'Read', action: 'test.read' },
          ],
        },
      ],
    });
    const failed = await runner.runFlow('main', { catalog, seed: 3 });
    expect(failed.status).toBe('fail');
    const resumed = await runner.runFlow('main', {
      catalog,
      seed: failed.seed,
      timestamp: failed.timestamp,
      startIndex: 1,
      priorSteps: failed.steps.slice(0, 1),
    });
    expect(resumed.status).toBe('pass');
    expect(resumed.timestamp).toBe(failed.timestamp);
    expect(resumed.steps.map((step) => step.outcome)).toEqual([
      'success',
      'success',
      'success',
    ]);
    expect(resumed.steps[2]!.result.title).toBe('Oak desk');
  });
});
