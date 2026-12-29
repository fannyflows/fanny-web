/**
 * Live UI pace — same labels and timings as Flutter `UiFlowPace`.
 * Spec reference: fannyflows/fanny `lib/src/engine/ui_flow_config.dart`.
 */

export type UiFlowPace = 'follow' | 'fast' | 'demo';

export type PaceTimings = {
  /** Ring appears before the action runs. */
  highlightLeadInMs: number;
  /** Fade after the action (does not block the next step). */
  highlightFadeOutMs: number;
  /** Smooth scroll into view before a visual action. */
  ensureVisibleMs: number;
  /** Pause after a visual action so the result is readable (demo). */
  actionDwellMs: number;
  /** Delay between characters when demo types into a field. */
  typeCharIntervalMs: number;
};

const FAST: PaceTimings = {
  highlightLeadInMs: 0,
  highlightFadeOutMs: 80,
  ensureVisibleMs: 0,
  actionDwellMs: 0,
  typeCharIntervalMs: 0,
};

const FOLLOW: PaceTimings = {
  highlightLeadInMs: 160,
  highlightFadeOutMs: 140,
  ensureVisibleMs: 200,
  actionDwellMs: 0,
  typeCharIntervalMs: 0,
};

const DEMO: PaceTimings = {
  highlightLeadInMs: 280,
  highlightFadeOutMs: 200,
  ensureVisibleMs: 480,
  actionDwellMs: 700,
  typeCharIntervalMs: 40,
};

/** Resolve timings for a pace, with optional test overrides. */
export function paceTimings(
  pace: UiFlowPace,
  overrides?: Partial<PaceTimings>,
): PaceTimings {
  const base = pace === 'demo' ? DEMO : pace === 'follow' ? FOLLOW : FAST;
  // Fast stays zero-delay unless a host explicitly overrides it.
  if (!overrides) return { ...base };
  return { ...base, ...overrides };
}

export function isUiFlowPace(value: unknown): value is UiFlowPace {
  return value === 'follow' || value === 'fast' || value === 'demo';
}

/** Demo narration: caption, else name, else action. */
export function demoNarration(step: {
  caption?: string;
  name: string;
  action: string;
}): string {
  const caption = step.caption?.trim();
  if (caption) return caption;
  const name = step.name.trim();
  if (name) return name;
  return step.action;
}

export type PaceDelayOptions = {
  signal?: AbortSignal;
  /** Called between ticks while waiting; used for pause/step. */
  gate?: (signal: AbortSignal) => Promise<void>;
};

/**
 * Wait `ms`, honouring AbortSignal and an optional pause gate.
 * Resolves immediately when `ms` is ≤ 0.
 */
export async function paceDelay(
  ms: number,
  options: PaceDelayOptions = {},
): Promise<void> {
  if (ms <= 0) return;
  const signal = options.signal;
  if (signal?.aborted) {
    throw abortError();
  }
  const started = Date.now();
  while (Date.now() - started < ms) {
    if (signal?.aborted) throw abortError();
    if (options.gate && signal) {
      await options.gate(signal);
      if (signal.aborted) throw abortError();
    }
    const remaining = ms - (Date.now() - started);
    if (remaining <= 0) return;
    const slice = Math.min(remaining, 50);
    await sleep(slice, signal);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError(): Error {
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}
