import {
  applyExtract,
  evaluateExpect,
  evaluateRequire,
  extractFields,
} from '../assertions.js';
import { ExpandError } from '../errors.js';
import { expandFlow } from '../expand.js';
import { FANNY_FLOW_FORMAT_VERSION } from '../format.js';
import { interpolate } from '../interpolate.js';
import { createRandom, freshSeed } from '../random.js';
import {
  createDomDriver,
  HUMAN_GATED_UI_ACTIONS,
  type CreatedDomDriver,
} from '../dom/driver.js';
import type { DomDriver, DomDriverOptions } from '../dom/types.js';
import { PASSWORD_MASK } from '../dom/visible.js';
import type { UiFlowPace } from '../pace.js';
import type { FannyCatalog, FannyFlow, FannyStep } from '../types.js';
import {
  ActionRegistry,
  uiActionUnavailableMessage,
  unknownActionMessage,
} from './registry.js';
import type {
  ActionContext,
  ActionHandler,
  ConfirmMutatingAction,
  CreateRunnerOptions,
  FlowRunResult,
  FlowRunStatus,
  RegisterActionOptions,
  RunFlowOptions,
  RunnerHooks,
  StepOutcome,
  StepRunResult,
} from './types.js';

type Halt = {
  asError: boolean;
  message: string;
  skipReason: string;
};

type InternalStep = {
  result: Record<string, unknown>;
  extracted: Record<string, unknown>;
  resolvedParams: Record<string, unknown>;
  outcome: StepOutcome;
  error?: string;
  durationMs: number;
  attempt: number;
};

function nowMs(): number {
  return Date.now();
}

function abortError(): Error {
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function raceAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(
      signal.reason instanceof Error ? signal.reason : abortError(),
    );
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason instanceof Error ? signal.reason : abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'AbortError') ||
    (typeof DOMException !== 'undefined' &&
      error instanceof DOMException &&
      error.name === 'AbortError')
  );
}

function platformsOf(when: FannyStep['when']): string[] | undefined {
  if (!when?.platform) return undefined;
  return Array.isArray(when.platform) ? when.platform : [when.platform];
}

async function withDeadline<T>(
  work: (signal: AbortSignal) => Promise<T>,
  deadlineMs: number | undefined,
  parent: AbortSignal | undefined,
  label: string,
): Promise<T> {
  if (deadlineMs == null || deadlineMs <= 0) {
    if (parent?.aborted) {
      throw parent.reason instanceof Error ? parent.reason : abortError();
    }
    if (!parent) return work(new AbortController().signal);
    return await raceAbort(work(parent), parent);
  }

  const controller = new AbortController();
  const onParentAbort = () => {
    controller.abort(parent?.reason);
  };
  if (parent) {
    if (parent.aborted) onParentAbort();
    else parent.addEventListener('abort', onParentAbort, { once: true });
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(
        `${label} did not return in ${deadlineMs / 1000}s. Raise it with "timeoutSeconds" on the step, or stepTimeoutSeconds on the runner.`,
      );
      err.name = 'TimeoutError';
      controller.abort(err);
      reject(err);
    }, deadlineMs);
  });

  try {
    const running = work(controller.signal);
    const raced = parent ? raceAbort(running, parent) : running;
    return await Promise.race([raced, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (parent) parent.removeEventListener('abort', onParentAbort);
  }
}

export type FannyRunner = {
  readonly enabled: boolean;
  readonly formatVersion: typeof FANNY_FLOW_FORMAT_VERSION;
  readonly platform: string;
  registerAction(
    name: string,
    handler: ActionHandler,
    options?: RegisterActionOptions,
  ): void;
  unregisterAction(name: string): boolean;
  runFlow(
    flowIdOrFlow: string | FannyFlow,
    options?: RunFlowOptions,
  ): Promise<FlowRunResult>;
};

/**
 * Create a Fanny flow runner.
 *
 * Fanny must only be enabled behind a development or feature flag
 * (`enabled: true`).
 */
export function createRunner(options: CreateRunnerOptions): FannyRunner {
  const registry = new ActionRegistry();
  const hooks: RunnerHooks = options.hooks ?? {};
  const defaultPlatform = options.platform ?? 'web';
  const confirmMutating: ConfirmMutatingAction | undefined =
    options.confirmMutatingAction;
  const defaultCatalog = options.catalog;
  const defaultSeed = options.seed;
  const globalTimeoutSeconds = options.stepTimeoutSeconds;
  const getPace = (): UiFlowPace => {
    const value = options.pace;
    if (typeof value === 'function') return value();
    return value ?? 'fast';
  };
  let runPaceOverride: UiFlowPace | undefined;
  const driver = resolveDriver(options.dom, {
    getPace: () => {
      // Run-level pace override is applied inside runFlow via a mutable slot.
      return runPaceOverride ?? getPace();
    },
    paceTimings: options.paceTimings,
    paceGate: options.paceGate,
  });
  if (driver) {
    for (const [name, handler] of Object.entries(driver.handlers)) {
      if (!registry.has(name)) registry.register(name, handler);
    }
  }

  const runner: FannyRunner = {
    enabled: options.enabled,
    formatVersion: FANNY_FLOW_FORMAT_VERSION,
    platform: defaultPlatform,

    registerAction(name, handler, registerOptions) {
      registry.register(name, handler, registerOptions);
    },

    unregisterAction(name) {
      return registry.unregister(name);
    },

    async runFlow(flowIdOrFlow, runOptions = {}) {
      const previous = runPaceOverride;
      runPaceOverride = runOptions.pace;
      try {
        return await runFlowInternal({
          enabled: options.enabled,
          flowIdOrFlow,
          runOptions,
          catalog: runOptions.catalog ?? defaultCatalog,
          registry,
          hooks,
          platform: defaultPlatform,
          confirmMutating,
          defaultSeed,
          globalTimeoutSeconds,
          driver,
        });
      } finally {
        runPaceOverride = previous;
      }
    },
  };

  return runner;
}

function resolveDriver(
  dom: boolean | DomDriver | DomDriverOptions | undefined,
  pace: {
    getPace: () => UiFlowPace;
    paceTimings?: CreateRunnerOptions['paceTimings'];
    paceGate?: CreateRunnerOptions['paceGate'];
  },
): CreatedDomDriver | undefined {
  if (dom == null || dom === false) return undefined;
  if (typeof dom === 'object' && 'handlers' in dom && 'probe' in dom) {
    return dom as CreatedDomDriver;
  }
  const base: DomDriverOptions =
    dom === true ? {} : { ...(dom as DomDriverOptions) };
  return createDomDriver({
    ...base,
    pace: base.pace ?? pace.getPace,
    paceTimings: base.paceTimings ?? pace.paceTimings,
    paceGate: base.paceGate ?? pace.paceGate,
  });
}

function maskSensitive(
  params: Record<string, unknown>,
  result: Record<string, unknown>,
): {
  params: Record<string, unknown>;
  result: Record<string, unknown>;
} {
  if (result.sensitive !== true) return { params, result };
  const maskedParams = { ...params };
  if ('text' in maskedParams) maskedParams.text = PASSWORD_MASK;
  const maskedResult = { ...result };
  if ('text' in maskedResult) maskedResult.text = PASSWORD_MASK;
  if (Array.isArray(maskedResult.texts)) {
    maskedResult.texts = (maskedResult.texts as unknown[]).map(
      () => PASSWORD_MASK,
    );
  }
  return { params: maskedParams, result: maskedResult };
}

async function runFlowInternal(args: {
  enabled: boolean;
  flowIdOrFlow: string | FannyFlow;
  runOptions: RunFlowOptions;
  catalog: FannyCatalog | undefined;
  registry: ActionRegistry;
  hooks: RunnerHooks;
  platform: string;
  confirmMutating: ConfirmMutatingAction | undefined;
  defaultSeed: number | undefined;
  globalTimeoutSeconds: number | undefined;
  driver: CreatedDomDriver | undefined;
}): Promise<FlowRunResult> {
  const started = nowMs();
  const signal = args.runOptions.signal;

  if (!args.enabled) {
    throw new Error(
      'Fanny is disabled. Pass enabled: true only behind a development or feature flag.',
    );
  }

  const seed = args.runOptions.seed ?? args.defaultSeed ?? freshSeed();
  const random = createRandom(seed);

  let flow: FannyFlow;
  if (typeof args.flowIdOrFlow === 'string') {
    if (!args.catalog) {
      throw new Error(
        `Cannot resolve flow "${args.flowIdOrFlow}" without a catalog`,
      );
    }
    const found = args.catalog.flows.find((f) => f.id === args.flowIdOrFlow);
    if (!found) {
      throw new Error(`Unknown flow id "${args.flowIdOrFlow}"`);
    }
    flow = found;
  } else {
    flow = args.flowIdOrFlow;
  }

  let expanded: FannyFlow;
  try {
    if (!args.catalog) {
      // Expansion still needs a lookup map; use the flow alone if no nested calls.
      expanded = expandFlow(flow, [flow]);
    } else {
      expanded = expandFlow(flow, args.catalog);
    }
  } catch (error) {
    const message =
      error instanceof ExpandError || error instanceof Error
        ? error.message
        : String(error);
    const result: FlowRunResult = {
      status: 'fail',
      flow,
      seed,
      steps: [],
      vars: {},
      error: message,
      durationMs: nowMs() - started,
      timestamp: args.runOptions.timestamp ?? String(Date.now()),
    };
    await args.hooks.onFlowEnd?.({ result });
    return result;
  }

  const vars: Record<string, unknown> = {};
  const stepExtracts: Record<string, unknown>[] = [];
  const completed: StepRunResult[] = [];
  let runError: string | undefined;
  let status: FlowRunStatus = 'pass';
  let cancelled = false;

  const timestamp = args.runOptions.timestamp ?? String(Date.now());
  const startIndex = Math.max(0, args.runOptions.startIndex ?? 0);
  for (const prior of args.runOptions.priorSteps ?? []) {
    completed.push(prior);
    stepExtracts.push({ ...prior.extracted });
    applyExtract(vars, prior.extracted);
  }

  const emitEnd = async (
    step: FannyStep,
    index: number,
    result: StepRunResult,
  ) => {
    await args.hooks.onStepEnd?.({ flow: expanded, step, index, result });
  };

  const store = async (
    step: FannyStep,
    index: number,
    internal: InternalStep,
    replacePrevious: boolean,
  ): Promise<StepRunResult> => {
    const recorded: StepRunResult = {
      stepId: step.id,
      stepName: step.name,
      action: step.action,
      outcome: internal.outcome,
      result: internal.result,
      extracted: internal.extracted,
      resolvedParams: internal.resolvedParams,
      error: internal.error,
      durationMs: internal.durationMs,
      attempt: internal.attempt,
    };

    if (replacePrevious && completed.length > 0) {
      completed.pop();
      stepExtracts.pop();
      // Rebuild vars from remaining extracts (nulls already omitted).
      for (const key of Object.keys(vars)) delete vars[key];
      for (const prior of completed) {
        applyExtract(vars, prior.extracted);
      }
    }

    completed.push(recorded);
    stepExtracts.push({ ...internal.extracted });
    applyExtract(vars, internal.extracted);
    await emitEnd(step, index, recorded);
    return recorded;
  };

  const drainRemaining = async (
    fromIndex: number,
    skipReason: string,
  ): Promise<void> => {
    for (let j = fromIndex; j < expanded.steps.length; j++) {
      const step = expanded.steps[j]!;
      if (step.alwaysRun) {
        // alwaysRun still executes after stop / cancel (Flutter semantics).
        await runStep(j, step, { ignoreCancel: true });
        const skipTo = await applySkipGroupIfNeeded(j);
        if (skipTo != null) j = skipTo - 1;
        continue;
      }
      await store(
        step,
        j,
        {
          result: {},
          extracted: {},
          resolvedParams: {},
          outcome: 'skipped',
          error: skipReason,
          durationMs: 0,
          attempt: 0,
        },
        false,
      );
    }
  };

  const applySkipGroupIfNeeded = async (
    gateIndex: number,
  ): Promise<number | null> => {
    const last = completed[completed.length - 1];
    if (!last || last.result.skipGroup !== true) return null;
    const group = expanded.steps[gateIndex]!.group;
    if (!group) return null;
    const reason =
      (typeof last.result.message === 'string' && last.result.message) ||
      `Skipped: group "${group}" already satisfied`;
    let j = gateIndex + 1;
    while (j < expanded.steps.length && expanded.steps[j]!.group === group) {
      const step = expanded.steps[j]!;
      await store(
        step,
        j,
        {
          result: {},
          extracted: {},
          resolvedParams: {},
          outcome: 'skipped',
          error: reason,
          durationMs: 0,
          attempt: 0,
        },
        false,
      );
      j++;
    }
    return j;
  };

  const interpolateFinder = (
    finder: Record<string, unknown> | undefined,
    step: FannyStep,
    where: string,
  ): Record<string, unknown> => {
    if (!finder) return {};
    return interpolate(finder, {
      vars,
      steps: stepExtracts,
      timestamp,
      random,
      where: `${where} of step "${step.id}"`,
    }) as Record<string, unknown>;
  };

  const evaluateWhen = async (
    step: FannyStep,
    gateSignal: AbortSignal | undefined,
  ): Promise<{ skip: boolean; message?: string; skipGroup?: boolean }> => {
    const gate = step.when;
    if (!gate) return { skip: false };

    const platforms = platformsOf(gate);
    const hasPlatform = platforms != null && platforms.length > 0;
    const hasVisible = gate.visible != null;
    const hasNotVisible = gate.notVisible != null;

    if (hasVisible && hasNotVisible) {
      throw new Error(
        `Step "${step.id}" when cannot set both visible and notVisible`,
      );
    }
    if (!hasPlatform && !hasVisible && !hasNotVisible) {
      throw new Error(
        `Step "${step.id}" when requires platform and/or visible or notVisible`,
      );
    }

    if (hasPlatform && !platforms!.includes(args.platform)) {
      return {
        skip: true,
        message: 'Skipped: when.platform not met',
        skipGroup: gate.skipGroup === true,
      };
    }

    if (hasVisible || hasNotVisible) {
      if (!args.driver) {
        return {
          skip: true,
          message:
            'Skipped: when.visible / when.notVisible is not available without the web DOM driver',
          skipGroup: gate.skipGroup === true,
        };
      }
      const raw = (hasVisible ? gate.visible : gate.notVisible) as Record<
        string,
        unknown
      >;
      const finder = interpolateFinder(raw, step, 'the "when" finder');
      const met = await args.driver.probe(finder, {
        expectVisible: hasVisible,
        timeoutSeconds: gate.timeoutSeconds ?? 0,
        signal: gateSignal,
      });
      if (met) return { skip: false };
      return {
        skip: true,
        message: 'Skipped: when not met',
        skipGroup: gate.skipGroup === true,
      };
    }

    return { skip: false };
  };

  const invokeAction = async (
    step: FannyStep,
    resolvedParams: Record<string, unknown>,
    attemptSignal: AbortSignal,
  ): Promise<Record<string, unknown>> => {
    const registered = args.registry.get(step.action);

    if (!registered) {
      if (step.action.startsWith('ui.')) {
        throw new Error(uiActionUnavailableMessage(step.action));
      }
      throw new Error(unknownActionMessage(step.action));
    }

    if (registered.mutates && args.confirmMutating) {
      const ok = await args.confirmMutating({
        action: step.action,
        params: resolvedParams,
        step,
        flow: expanded,
      });
      if (!ok) {
        throw new Error(`Mutating action "${step.action}" was not confirmed`);
      }
    }

    const ctx: ActionContext = {
      signal: attemptSignal,
      step,
      flow: expanded,
      vars,
    };

    const repeat = step.repeat;
    if (!repeat) {
      return await Promise.resolve(registered.handler(resolvedParams, ctx));
    }

    const hasTimes = repeat.times != null;
    const hasWhile = repeat.whileVisible != null;
    if (hasTimes === hasWhile) {
      throw new Error(
        `Step "${step.id}" repeat requires exactly one of times or whileVisible`,
      );
    }

    if (hasTimes) {
      const times = repeat.times!;
      if (times < 1) {
        throw new Error(`Step "${step.id}" repeat.times must be ≥ 1`);
      }
      let last: Record<string, unknown> = {};
      for (let i = 0; i < times; i++) {
        last = await Promise.resolve(registered.handler(resolvedParams, ctx));
      }
      return { ...last, iterations: times };
    }

    if (!args.driver) {
      throw new Error(
        `Step "${step.id}" repeat.whileVisible is not available without the web DOM driver`,
      );
    }
    const whileFinder = interpolateFinder(
      repeat.whileVisible as Record<string, unknown>,
      step,
      'the "repeat" finder',
    );
    const max = repeat.max != null && repeat.max >= 1 ? repeat.max : 20;
    let last: Record<string, unknown> = {};
    let iterations = 0;
    while (iterations < max) {
      const stillVisible = await args.driver.probe(whileFinder, {
        expectVisible: true,
        timeoutSeconds: 0,
        signal: attemptSignal,
      });
      if (!stillVisible) break;
      last = await Promise.resolve(registered.handler(resolvedParams, ctx));
      iterations++;
    }
    return { ...last, iterations };
  };

  const runStepOnce = async (
    index: number,
    step: FannyStep,
    attempt: number,
    replacePrevious: boolean,
    markFlakyOnSuccess: boolean,
    stepOptions: { ignoreCancel?: boolean } = {},
  ): Promise<Halt | null> => {
    const stepStarted = nowMs();
    const activeSignal = stepOptions.ignoreCancel ? undefined : signal;
    await args.hooks.onStepStart?.({
      flow: expanded,
      step,
      index,
      attempt,
    });

    if (activeSignal?.aborted) {
      cancelled = true;
      await store(
        step,
        index,
        {
          result: {},
          extracted: {},
          resolvedParams: {},
          outcome: 'skipped',
          error: 'Cancelled',
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      return {
        asError: false,
        message: 'Cancelled',
        skipReason: 'Stopped by cancellation',
      };
    }

    // 1. require
    const blocked = evaluateRequire(step.require, {
      vars,
      steps: stepExtracts,
      timestamp,
      where: `step "${step.id}"`,
    });
    if (blocked) {
      await store(
        step,
        index,
        {
          result: {},
          extracted: {},
          resolvedParams: {},
          outcome: 'blocked',
          error: blocked.message,
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      if (step.continueOnFail) return null;
      return {
        asError: false,
        message: blocked.message,
        skipReason: `Not executed: step ${index + 1} ("${step.name}") was blocked — ${blocked.message}`,
      };
    }

    // 2. when
    const whenResult = await evaluateWhen(step, activeSignal);
    if (whenResult.skip) {
      await store(
        step,
        index,
        {
          result: {
            ...(whenResult.skipGroup ? { skipGroup: true } : {}),
            message: whenResult.message,
          },
          extracted: {},
          resolvedParams: {},
          outcome: 'skipped',
          error: whenResult.message,
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      return null;
    }

    // 3. interpolate params
    let resolvedParams: Record<string, unknown> = {};
    try {
      resolvedParams = interpolate(step.params, {
        vars,
        steps: stepExtracts,
        timestamp,
        random,
        where: `step "${step.id}"`,
      }) as Record<string, unknown>;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await store(
        step,
        index,
        {
          result: {},
          extracted: {},
          resolvedParams: {},
          outcome: 'failed',
          error: message,
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      if (step.continueOnFail) return null;
      return {
        asError: true,
        message,
        skipReason: `Not executed: step ${index + 1} ("${step.name}") failed — ${message}`,
      };
    }

    // 4–5. deadline + action (+ repeat)
    const ownTimeout = step.timeoutSeconds;
    const deadlineSeconds = HUMAN_GATED_UI_ACTIONS.has(step.action)
      ? undefined
      : ownTimeout != null
        ? ownTimeout
        : args.globalTimeoutSeconds;
    const deadlineMs =
      deadlineSeconds != null && deadlineSeconds > 0
        ? deadlineSeconds * 1000
        : undefined;

    let rawResult: Record<string, unknown>;
    try {
      rawResult = await withDeadline(
        (attemptSignal) => invokeAction(step, resolvedParams, attemptSignal),
        deadlineMs,
        activeSignal,
        `Step "${step.id}" (${step.action})`,
      );
    } catch (error) {
      if (isAbortError(error) || activeSignal?.aborted) {
        cancelled = true;
        await store(
          step,
          index,
          {
            result: {},
            extracted: {},
            resolvedParams,
            outcome: 'skipped',
            error: 'Cancelled',
            durationMs: nowMs() - stepStarted,
            attempt,
          },
          replacePrevious,
        );
        return {
          asError: false,
          message: 'Cancelled',
          skipReason: 'Stopped by cancellation',
        };
      }
      const message = error instanceof Error ? error.message : String(error);
      const unsupported =
        error instanceof Error &&
        'status' in error &&
        (error as { status?: unknown }).status === 'unsupported';
      await store(
        step,
        index,
        {
          result: unsupported ? { status: 'unsupported' } : {},
          extracted: {},
          resolvedParams,
          outcome: 'failed',
          error: message,
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      if (step.continueOnFail) return null;
      return {
        asError: true,
        message,
        skipReason: `Not executed: step ${index + 1} ("${step.name}") failed — ${message}`,
      };
    }

    const masked = maskSensitive(resolvedParams, rawResult);
    resolvedParams = masked.params;
    rawResult = masked.result;

    // 6. extract
    const extracted = extractFields(rawResult, step.extract);

    // 7. expect
    const expectationFailure = evaluateExpect(step.expect, rawResult);
    if (expectationFailure) {
      await store(
        step,
        index,
        {
          result: rawResult,
          extracted,
          resolvedParams,
          outcome: 'failed',
          error: expectationFailure.message,
          durationMs: nowMs() - stepStarted,
          attempt,
        },
        replacePrevious,
      );
      if (step.continueOnFail) return null;
      return {
        asError: true,
        message: expectationFailure.message,
        skipReason: `Not executed: step ${index + 1} ("${step.name}") failed — ${expectationFailure.message}`,
      };
    }

    // 8. success / flaky
    await store(
      step,
      index,
      {
        result: rawResult,
        extracted,
        resolvedParams,
        outcome: markFlakyOnSuccess ? 'flaky' : 'success',
        durationMs: nowMs() - stepStarted,
        attempt,
      },
      replacePrevious,
    );
    return null;
  };

  const runStep = async (
    index: number,
    step: FannyStep,
    stepOptions: { ignoreCancel?: boolean } = {},
  ): Promise<Halt | null> => {
    const maxAttempts = 1 + (step.retry < 0 ? 0 : step.retry);
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const isLastAttempt = attempt === maxAttempts - 1;
      const halt = await runStepOnce(
        index,
        step,
        attempt,
        attempt > 0,
        attempt > 0,
        stepOptions,
      );
      if (halt == null) return null;
      if (halt.asError && !isLastAttempt && !step.continueOnFail) {
        continue;
      }
      return halt;
    }
    return null;
  };

  try {
    for (let i = startIndex; i < expanded.steps.length; i++) {
      if (signal?.aborted) {
        cancelled = true;
        await drainRemaining(i, 'Stopped by cancellation');
        status = 'cancelled';
        runError = 'Cancelled';
        break;
      }

      const step = expanded.steps[i]!;
      const halt = await runStep(i, step);
      if (halt != null) {
        await drainRemaining(i + 1, halt.skipReason);
        if (cancelled) {
          status = 'cancelled';
          runError = halt.message;
        } else {
          status = 'fail';
          runError = halt.message;
        }
        break;
      }

      const skipTo = await applySkipGroupIfNeeded(i);
      if (skipTo != null) i = skipTo - 1;
    }
  } catch (error) {
    status = 'fail';
    runError = error instanceof Error ? error.message : String(error);
  }

  // continueOnFail may record failed/blocked steps while the run still
  // finishes every step — that is a pass (matches Flutter + conformance).

  const result: FlowRunResult = {
    status,
    flow: expanded,
    seed,
    steps: completed,
    vars: { ...vars },
    error: runError,
    durationMs: nowMs() - started,
    timestamp,
  };
  await args.hooks.onFlowEnd?.({ result });
  return result;
}
