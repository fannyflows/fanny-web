import type { PaceTimings, UiFlowPace } from '../pace.js';

/** Host options for {@link createDomDriver}. */
export type DomDriverOptions = {
  /**
   * Search root. Defaults to `document`. Pass a shadow host or subtree to
   * limit finders.
   */
  root?: ParentNode | Document | Element | ShadowRoot;
  /**
   * Attribute matched by the portable `identifier` finder.
   * Default: `data-testid`.
   */
  testIdAttribute?: string;
  /** Poll interval while waiting for a finder, in milliseconds. Default 50. */
  pollInterval?: number;
  /**
   * Finder wait budget in seconds when a step has no `timeoutSeconds`.
   * Default 15 (Flutter `UiFlowConfig.waitTimeout`).
   */
  defaultTimeout?: number;
  /**
   * Live pace (Flutter `UiFlowPace`). Default `fast`.
   * Pass a getter when the HUD can change pace mid-run.
   */
  pace?: UiFlowPace | (() => UiFlowPace);
  /** Override pace timings (tests / short demos). */
  paceTimings?: Partial<PaceTimings>;
  /** Pause/step gate while typing or dwelling. */
  paceGate?: (signal: AbortSignal) => Promise<void>;
  /** Resolve a portable `l10n` key to visible text. */
  resolveL10n?: (key: string) => string | undefined;
  /** Host confirm UI for `ui.confirm`. Falls back to `window.confirm`. */
  confirm?: (info: {
    message: string;
    title?: string;
    yes?: string;
    no?: string;
  }) => Promise<boolean> | boolean;
  /** Host prompt UI for `ui.ask`. Falls back to `window.prompt`. */
  ask?: (info: {
    message: string;
    title?: string;
    hint?: string;
    initial?: string;
  }) => Promise<string | null> | string | null;
  /**
   * Capture a named screenshot. When omitted, `ui.screenshot` records the
   * name and reports `bytes: 0` if the host cannot encode pixels.
   */
  captureScreenshot?: (info: {
    name: string;
    root: ParentNode;
  }) =>
    | Promise<{ bytes: number; dataUrl?: string }>
    | { bytes: number; dataUrl?: string };
};

export type DomProbeOptions = {
  expectVisible: boolean;
  timeoutSeconds?: number;
  signal?: AbortSignal;
};

export type DomDriver = {
  readonly testIdAttribute: string;
  readonly pollInterval: number;
  readonly defaultTimeout: number;
  /** Current search root. */
  getRoot(): ParentNode;
  /**
   * True when the finder is (or is not) visible, honouring the wait budget.
   * `timeoutSeconds` 0 checks the current tree only.
   */
  probe(
    finder: Record<string, unknown>,
    options: DomProbeOptions,
  ): Promise<boolean>;
};
