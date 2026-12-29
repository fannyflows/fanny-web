import type { FindOptions } from './find.js';
import { describeFinder, findElements } from './find.js';

export type WaitContext = FindOptions & {
  pollInterval: number;
  defaultTimeout: number;
  signal?: AbortSignal;
};

function timeoutMs(
  params: Record<string, unknown>,
  defaultTimeout: number,
): number {
  const raw = params.timeoutSeconds;
  const seconds =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number(raw)
        : defaultTimeout;
  if (!Number.isFinite(seconds) || seconds < 0) return defaultTimeout * 1000;
  return seconds * 1000;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const reason = signal.reason;
  if (reason instanceof Error) throw reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  throw err;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      throwIfAborted(signal);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      try {
        throwIfAborted(signal);
      } catch (error) {
        reject(error);
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Poll until a match exists (and optional visible/enabled filters hold). */
export async function waitForMatch(
  params: Record<string, unknown>,
  ctx: WaitContext,
): Promise<{ element: Element; matchedCount: number }> {
  const budget = timeoutMs(params, ctx.defaultTimeout);
  const deadline = Date.now() + budget;
  const requireVisible = params.visible === true || ctx.requireVisible === true;
  const target = describeFinder(params, ctx.selector, ctx.role);

  while (true) {
    throwIfAborted(ctx.signal);
    const found = findElements(params, {
      ...ctx,
      requireVisible,
    });
    if (found.picked) {
      return { element: found.picked, matchedCount: found.matches.length };
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `Timed out after ${budget / 1000}s waiting for ${target}`,
      );
    }
    await sleep(ctx.pollInterval, ctx.signal);
  }
}

/** Poll until no match remains. */
export async function waitUntilGone(
  params: Record<string, unknown>,
  ctx: WaitContext,
): Promise<void> {
  const budget = timeoutMs(params, ctx.defaultTimeout);
  const deadline = Date.now() + budget;
  const target = describeFinder(params, ctx.selector, ctx.role);

  while (true) {
    throwIfAborted(ctx.signal);
    const found = findElements(params, {
      ...ctx,
      requireVisible: params.visible === true,
    });
    if (found.matches.length === 0) return;
    if (Date.now() >= deadline) {
      throw new Error(
        `Timed out after ${budget / 1000}s waiting for ${target} to disappear`,
      );
    }
    await sleep(ctx.pollInterval, ctx.signal);
  }
}

/** Probe visibility for `when` / `repeat.whileVisible`. */
export async function probeVisible(
  params: Record<string, unknown>,
  ctx: WaitContext,
  expectVisible: boolean,
  timeoutSeconds: number,
): Promise<boolean> {
  const check = (): boolean => {
    const found = findElements(params, { ...ctx, requireVisible: true });
    const visible = found.matches.length > 0;
    return expectVisible ? visible : !visible;
  };

  if (timeoutSeconds <= 0) return check();

  const deadline = Date.now() + timeoutSeconds * 1000;
  while (true) {
    throwIfAborted(ctx.signal);
    if (check()) return true;
    if (Date.now() >= deadline) return false;
    await sleep(ctx.pollInterval, ctx.signal);
  }
}
