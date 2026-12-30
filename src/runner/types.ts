import type { DomDriver, DomDriverOptions } from '../dom/types.js';
import type { PaceTimings, UiFlowPace } from '../pace.js';
import type { FannyCatalog, FannyFlow, FannyStep } from '../types.js';

/** Recorded outcome of one step attempt (kept after retries). */
export type StepOutcome =
  'success' | 'failed' | 'blocked' | 'skipped' | 'flaky';

/** Overall flow run status. */
export type FlowRunStatus = 'pass' | 'fail' | 'cancelled';

/** One completed step in a run (last attempt only). */
export type StepRunResult = {
  stepId: string;
  stepName: string;
  action: string;
  outcome: StepOutcome;
  /** Handler return value (empty for skipped / blocked before action). */
  result: Record<string, unknown>;
  extracted: Record<string, unknown>;
  resolvedParams: Record<string, unknown>;
  error?: string;
  durationMs: number;
  /** 0-based attempt index of the kept result. */
  attempt: number;
};

/** Result of `runFlow`, suitable for later JUnit export. */
export type FlowRunResult = {
  status: FlowRunStatus;
  /** Expanded flow that was executed. */
  flow: FannyFlow;
  seed: number;
  steps: StepRunResult[];
  /** Final `$vars` after extracts (nulls omitted). */
  vars: Record<string, unknown>;
  error?: string;
  durationMs: number;
  /** `$timestamp` used for this run, so a retry can keep it. */
  timestamp: string;
};

/** Context passed to action handlers. */
export type ActionContext = {
  signal: AbortSignal;
  step: FannyStep;
  flow: FannyFlow;
  vars: Readonly<Record<string, unknown>>;
};

/** Async or sync action handler. */
export type ActionHandler = (
  params: Record<string, unknown>,
  context: ActionContext,
) => Promise<Record<string, unknown>> | Record<string, unknown>;

/** Options when registering an action. */
export type RegisterActionOptions = {
  /**
   * When true, the runner calls `confirmMutatingAction` before invoking.
   * If the confirm hook returns false, the step fails.
   */
  mutates?: boolean;
};

export type ConfirmMutatingAction = (info: {
  action: string;
  params: Record<string, unknown>;
  step: FannyStep;
  flow: FannyFlow;
}) => Promise<boolean> | boolean;

export type StepStartEvent = {
  flow: FannyFlow;
  step: FannyStep;
  index: number;
  attempt: number;
};

export type StepEndEvent = {
  flow: FannyFlow;
  step: FannyStep;
  index: number;
  result: StepRunResult;
};

export type FlowEndEvent = {
  result: FlowRunResult;
};

export type RunnerHooks = {
  onStepStart?: (event: StepStartEvent) => void | Promise<void>;
  onStepEnd?: (event: StepEndEvent) => void | Promise<void>;
  onFlowEnd?: (event: FlowEndEvent) => void | Promise<void>;
};

export type CreateRunnerOptions = {
  /**
   * Feature flag. When `false`, `runFlow` refuses to start.
   * Keep Fanny gated out of production builds.
   */
  enabled: boolean;
  /** Catalog used to resolve `ui.runFlow` and string flow ids. */
  catalog?: FannyCatalog;
  /** Host platform id for `when.platform` (default `web`). */
  platform?: string;
  /** Default run seed when `runFlow` does not pass one. */
  seed?: number;
  /** Global step deadline in seconds when a step has no `timeoutSeconds`. */
  stepTimeoutSeconds?: number;
  /**
   * Live pace (Flutter `UiFlowPace`). Default `fast`.
   * Pass a getter when the HUD can change pace mid-run.
   */
  pace?: UiFlowPace | (() => UiFlowPace);
  /** Override pace timings (tests / short demos). */
  paceTimings?: Partial<PaceTimings>;
  /** Pause/step gate during pace delays in the DOM driver. */
  paceGate?: (signal: AbortSignal) => Promise<void>;
  /** Optional confirm gate for actions registered with `mutates: true`. */
  confirmMutatingAction?: ConfirmMutatingAction;
  hooks?: RunnerHooks;
  /**
   * Attach a DOM driver so portable `ui.*` actions run against the page.
   * `true` uses `createDomDriver()` defaults. Omit to leave `ui.*` unavailable.
   */
  dom?: boolean | DomDriver | DomDriverOptions;
};

export type RunFlowOptions = {
  seed?: number;
  signal?: AbortSignal;
  /** Override catalog for this run (expansion + flow lookup). */
  catalog?: FannyCatalog;
  /** Override pace for this run only. */
  pace?: UiFlowPace;
  /**
   * Resume at this step. Steps before it must be passed in `priorSteps`
   * so `$vars` and `$steps` stay intact. Matches Flutter `runFlowFrom`.
   */
  startIndex?: number;
  /** Results to keep when resuming. Skipped tail steps are omitted. */
  priorSteps?: StepRunResult[];
  /** Reuse the `$timestamp` from the run being continued. */
  timestamp?: string;
};
