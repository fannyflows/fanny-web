import { findElements } from '../dom/find.js';
import { PASSWORD_MASK } from '../dom/visible.js';
import {
  demoNarration,
  paceDelay,
  paceTimings,
  type PaceTimings,
  type UiFlowPace,
} from '../pace.js';
import type {
  FlowEndEvent,
  FlowRunStatus,
  RunnerHooks,
  StepEndEvent,
  StepOutcome,
  StepStartEvent,
  StepRunResult,
} from '../runner/types.js';
import type { FannyStep } from '../types.js';
import { createHudRecorder, type HudRecorder } from './recorder.js';

const HOST_ATTR = 'data-fanny-hud';
const NARRATION_ATTR = 'data-fanny-narration';
const NARROW_QUERY = '(max-width: 480px)';
const PAGE_INSET_PROP = 'padding-top';

export type CreateHudOptions = {
  /** Feature flag. When false, the HUD is not mounted. */
  enabled: boolean;
  document?: Document;
  /** Show Record controls and capture clicks and typing as Format 1.0 steps. */
  recorder?: boolean;
  /**
   * Initial live pace (Flutter `UiFlowPace`). Default `fast`.
   */
  pace?: UiFlowPace;
  /** Show Follow / Fast / Demo controls. */
  paceControl?: boolean;
  /** Override pace timings (tests / short demos). */
  paceTimings?: Partial<PaceTimings>;
  /**
   * When true and pace is `demo`, restart the work after it finishes
   * until Stop. Hosts enable this for a looping walkthrough.
   */
  demoLoop?: boolean;
};

export type FannyHud = {
  readonly enabled: boolean;
  readonly hooks: RunnerHooks;
  /** Current pace (mutable when `paceControl` is on). */
  pace: UiFlowPace;
  setPace(pace: UiFlowPace): void;
  /** Pause/step gate for runner and DOM pace delays. */
  waitPaceGate(signal: AbortSignal): Promise<void>;
  /** Demo loop flag (ignored unless pace is `demo`). */
  demoLoop: boolean;
  run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T>;
  pause(): void;
  resume(): void;
  step(): void;
  stop(): void;
  /** Hide the HUD after a run. Available when the runner is idle. */
  dismiss(): void;
  destroy(): void;
  /** Present when `recorder` is true. */
  recorder?: HudRecorder;
};

type GateWaiter = {
  resolve: () => void;
};

type OutcomeCounts = Record<StepOutcome, number>;

type FlowSummary = {
  name: string;
  status: FlowRunStatus;
  counts: OutcomeCounts;
};

/**
 * Minimal run HUD. Mounts only when `enabled` is true, and stays hidden
 * until a flow starts. Pause and step gate the runner through hooks; stop
 * aborts the run signal.
 */
export function createHud(options: CreateHudOptions): FannyHud {
  if (!options.enabled) {
    return disabledHud();
  }

  const recorder = options.recorder
    ? createHudRecorder(options.document ?? document, () => render())
    : undefined;

  const doc = options.document ?? document;
  const showPace = Boolean(options.paceControl);
  let currentPace: UiFlowPace = options.pace ?? 'fast';
  let demoLoop = Boolean(options.demoLoop);
  const timingOverrides = options.paceTimings;

  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.hidden = !options.recorder;
  applyHostChrome(host, Boolean(options.recorder));

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.append(
    styleSheet(doc),
    panel(doc, Boolean(options.recorder), showPace),
  );
  doc.body.append(host);

  const narration = doc.createElement('div');
  narration.setAttribute(NARRATION_ATTR, '');
  narration.setAttribute('role', 'status');
  narration.setAttribute('aria-live', 'polite');
  narration.hidden = true;
  applyNarrationChrome(narration);
  doc.body.append(narration);

  const ui = bindUi(shadow);
  let paused = false;
  let stepOnce = false;
  let running = false;
  let controller: AbortController | undefined;
  let waiter: GateWaiter | undefined;
  let highlightTarget: Element | undefined;
  let highlightFadeTimer: ReturnType<typeof setTimeout> | undefined;
  let results: StepRunResult[] = [];
  let flowSummaries: FlowSummary[] = [];
  let expanded = true;

  const setNarration = (text: string | null): void => {
    if (!text) {
      narration.hidden = true;
      narration.textContent = '';
      return;
    }
    narration.hidden = false;
    narration.textContent = text;
  };

  const render = (): void => {
    const showingSummary = !running && flowSummaries.length > 0;
    const narrow = isNarrow(doc);
    if (showingSummary) {
      ui.flow.textContent = 'Finished';
      ui.action.textContent =
        flowSummaries.length === 1 ? '1 flow' : `${flowSummaries.length} flows`;
      ui.status.textContent = batchStatus(flowSummaries);
      ui.results.replaceChildren(
        ...flowSummaries.map((summary) => summaryRow(doc, summary)),
      );
      const showDetails = !narrow || expanded;
      ui.results.hidden = !showDetails;
      ui.details.hidden = !narrow;
      ui.details.textContent = expanded ? 'Hide' : 'Details';
      setNarration(null);
    } else {
      ui.flow.textContent = ui.flow.dataset.name || '—';
      ui.action.textContent = ui.action.dataset.value || '—';
      ui.status.textContent = statusLabel();
      ui.results.hidden = false;
      ui.results.replaceChildren(
        ...results.map((step) => resultRow(doc, step)),
      );
      ui.details.hidden = true;
    }
    ui.pause.disabled = !running;
    ui.pause.textContent = paused ? 'Resume' : 'Pause';
    ui.step.disabled = !running;
    ui.stop.disabled = !running;
    ui.close.hidden = running;
    ui.close.disabled = running;
    if (ui.pace) {
      ui.pace.hidden = !showPace;
      for (const button of ui.pace.querySelectorAll('button')) {
        const value = button.getAttribute('data-pace');
        button.setAttribute(
          'aria-pressed',
          value === currentPace ? 'true' : 'false',
        );
        button.classList.toggle('selected', value === currentPace);
      }
    }
    if (recorder && ui.record && ui.json && ui.suggestions && ui.accept) {
      ui.record.textContent = recorder.recording ? 'Stop recording' : 'Record';
      ui.json.value = recorder.catalogJson();
      const suggested = recorder.suggestions();
      ui.suggestions.hidden = suggested.length === 0;
      ui.suggestions.textContent = suggested.length
        ? `Suggested waits: ${suggested.map((step) => step.params.identifier).join(', ')}`
        : '';
      ui.accept.hidden = suggested.length === 0;
    }
    placeHighlight();
    syncPageInset();
  };

  const statusLabel = (): string => {
    if (!running) return ui.status.dataset.final || 'idle';
    if (paused) return 'paused';
    return ui.status.dataset.live || 'running';
  };

  const release = (): void => {
    const current = waiter;
    waiter = undefined;
    current?.resolve();
  };

  const blurActive = (): void => {
    const active = doc.activeElement;
    if (active instanceof HTMLElement && active !== doc.body) {
      active.blur();
    }
  };

  const clearPageInset = (): void => {
    doc.documentElement.style.removeProperty(PAGE_INSET_PROP);
  };

  const syncPageInset = (): void => {
    const view = doc.defaultView;
    const narrow =
      typeof view?.matchMedia === 'function'
        ? view.matchMedia(NARROW_QUERY).matches === true
        : false;
    if (host.hidden || !narrow) {
      clearPageInset();
      return;
    }
    const panelEl = shadow.querySelector('.panel') as HTMLElement | null;
    const height = panelEl?.getBoundingClientRect().height ?? 0;
    const inset = Math.ceil(height + 8);
    doc.documentElement.style.setProperty(
      PAGE_INSET_PROP,
      `${inset}px`,
      'important',
    );
  };

  const waitIfPaused = async (signal: AbortSignal): Promise<void> => {
    if (!paused || signal.aborted) return;
    await new Promise<void>((resolve) => {
      const finish = () => {
        signal.removeEventListener('abort', onAbort);
        if (waiter?.resolve === finish) waiter = undefined;
        resolve();
      };
      const onAbort = () => finish();
      waiter = { resolve: finish };
      signal.addEventListener('abort', onAbort, { once: true });
    });
    if (stepOnce) {
      stepOnce = false;
      paused = true;
    }
  };

  const hooks: RunnerHooks = {
    async onStepStart(event: StepStartEvent) {
      if (event.index === 0 && event.attempt === 0) {
        results = [];
      }
      ui.flow.dataset.name = event.flow.name;
      ui.action.dataset.value = event.step.action;
      ui.status.dataset.live = 'running';
      ui.status.dataset.final = '';
      if (highlightFadeTimer) {
        clearTimeout(highlightFadeTimer);
        highlightFadeTimer = undefined;
      }
      ui.highlight.classList.remove('fade');
      ui.highlight.classList.toggle(
        'tap-cue',
        currentPace === 'demo' && event.step.action === 'ui.tap',
      );
      highlightTarget = findTarget(event.step, doc);
      running = true;
      host.hidden = false;
      applyHostChrome(host, true);
      if (currentPace === 'demo') {
        setNarration(demoNarration(event.step));
      } else {
        setNarration(null);
      }
      render();
      const signal = controller?.signal;
      if (signal) {
        await waitIfPaused(signal);
        const leadIn = (
          currentPace === 'fast'
            ? paceTimings('fast')
            : paceTimings(currentPace, timingOverrides)
        ).highlightLeadInMs;
        if (leadIn > 0 && !signal.aborted) {
          try {
            // Pause/step during lead-in go through the gate; do not call
            // waitIfPaused again after this or Step re-arms forever.
            await paceDelay(leadIn, {
              signal,
              gate: (s) => waitIfPaused(s),
            });
          } catch (error) {
            // Stop during lead-in: runner sees the aborted signal next.
            if (!(error instanceof Error) || error.name !== 'AbortError') {
              throw error;
            }
          }
        }
      }
      render();
    },
    async onStepEnd(event: StepEndEvent) {
      results = [...results, event.result];
      ui.status.dataset.live = event.result.outcome;
      const fadeMs = (
        currentPace === 'fast'
          ? paceTimings('fast')
          : paceTimings(currentPace, timingOverrides)
      ).highlightFadeOutMs;
      if (fadeMs > 0 && highlightTarget) {
        ui.highlight.classList.add('fade');
        const target = highlightTarget;
        highlightFadeTimer = setTimeout(() => {
          if (highlightTarget === target) highlightTarget = undefined;
          ui.highlight.classList.remove('fade', 'tap-cue');
          placeHighlight();
        }, fadeMs);
      } else {
        highlightTarget = undefined;
        ui.highlight.classList.remove('fade', 'tap-cue');
      }
      render();
    },
    async onFlowEnd(event: FlowEndEvent) {
      // Keep `running` true for the whole `run()` session so Stop still
      // applies when the caller runs several flows in one `run()` callback.
      paused = false;
      stepOnce = false;
      highlightTarget = undefined;
      ui.highlight.classList.remove('fade', 'tap-cue');
      setNarration(null);
      ui.status.dataset.final = event.result.status;
      results = event.result.steps;
      flowSummaries = [
        ...flowSummaries,
        {
          name: event.result.flow.name,
          status: event.result.status,
          counts: countOutcomes(event.result.steps),
        },
      ];
      blurActive();
      render();
      release();
    },
  };

  const onPause = () => {
    if (paused) hud.resume();
    else hud.pause();
  };
  bindPress(ui.pause, onPause);
  bindPress(ui.step, () => hud.step());
  bindPress(ui.stop, () => hud.stop());
  bindPress(ui.close, () => hud.dismiss());
  bindPress(ui.details, () => {
    expanded = !expanded;
    render();
  });
  if (ui.pace) {
    for (const button of ui.pace.querySelectorAll('button')) {
      bindPress(button as HTMLElement, () => {
        const value = button.getAttribute('data-pace');
        if (value === 'follow' || value === 'fast' || value === 'demo') {
          hud.setPace(value);
        }
      });
    }
  }
  if (ui.record) {
    bindPress(ui.record, () => {
      if (!recorder) return;
      if (recorder.recording) recorder.stop();
      else recorder.start();
      host.hidden = false;
      applyHostChrome(host, true);
      render();
    });
  }
  if (ui.copy) {
    bindPress(ui.copy, () => {
      if (!recorder) return;
      void doc.defaultView?.navigator.clipboard?.writeText(
        recorder.catalogJson(),
      );
    });
  }
  if (ui.download) {
    bindPress(ui.download, () => {
      if (!recorder) return;
      const blob = new Blob([recorder.catalogJson()], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = url;
      link.download = 'recorded-flow.json';
      link.click();
      URL.revokeObjectURL(url);
    });
  }
  if (ui.accept) {
    bindPress(ui.accept, () => {
      recorder?.acceptSuggestions();
      render();
    });
  }
  const refreshRecorder = () => {
    if (recorder?.recording) render();
  };
  doc.addEventListener('click', refreshRecorder, true);
  doc.addEventListener('input', refreshRecorder, true);

  const onViewport = () => {
    applyHostChrome(host, !host.hidden);
    placeHighlight();
    syncPageInset();
  };
  doc.defaultView?.addEventListener('scroll', onViewport, true);
  doc.defaultView?.addEventListener('resize', onViewport);
  const narrowMq =
    typeof doc.defaultView?.matchMedia === 'function'
      ? doc.defaultView.matchMedia(NARROW_QUERY)
      : undefined;
  narrowMq?.addEventListener?.('change', onViewport);

  const hud: FannyHud = {
    enabled: true,
    hooks,
    get pace() {
      return currentPace;
    },
    setPace(pace) {
      currentPace = pace;
      if (pace !== 'demo') setNarration(null);
      render();
    },
    waitPaceGate(signal) {
      return waitIfPaused(signal);
    },
    get demoLoop() {
      return demoLoop;
    },
    set demoLoop(value) {
      demoLoop = value;
    },
    async run(work) {
      controller = new AbortController();
      results = [];
      flowSummaries = [];
      expanded = !isNarrow(doc);
      running = true;
      host.hidden = false;
      applyHostChrome(host, true);
      ui.status.dataset.final = '';
      ui.status.dataset.live = paused ? 'paused' : 'running';
      ui.flow.dataset.name = '';
      ui.action.dataset.value = '';
      setNarration(null);
      render();
      try {
        let value: Awaited<ReturnType<typeof work>>;
        do {
          results = [];
          flowSummaries = [];
          value = await work(controller.signal);
          if (controller.signal.aborted) break;
        } while (demoLoop && currentPace === 'demo');
        return value;
      } finally {
        running = false;
        highlightTarget = undefined;
        controller = undefined;
        ui.action.dataset.value = '';
        setNarration(null);
        blurActive();
        // On narrow screens start collapsed so the finished bar stays short.
        if (isNarrow(doc)) expanded = false;
        render();
      }
    },
    pause() {
      paused = true;
      stepOnce = false;
      render();
    },
    resume() {
      paused = false;
      stepOnce = false;
      release();
      render();
    },
    step() {
      if (!running) return;
      if (!paused) {
        paused = true;
        render();
        return;
      }
      stepOnce = true;
      paused = false;
      release();
      render();
    },
    stop() {
      paused = false;
      stepOnce = false;
      controller?.abort();
      release();
      render();
    },
    dismiss() {
      if (running) return;
      host.hidden = true;
      applyHostChrome(host, false);
      clearPageInset();
      blurActive();
    },
    recorder,
    destroy() {
      hud.stop();
      recorder?.destroy();
      clearPageInset();
      if (highlightFadeTimer) clearTimeout(highlightFadeTimer);
      doc.removeEventListener('click', refreshRecorder, true);
      doc.removeEventListener('input', refreshRecorder, true);
      doc.defaultView?.removeEventListener('scroll', onViewport, true);
      doc.defaultView?.removeEventListener('resize', onViewport);
      narrowMq?.removeEventListener?.('change', onViewport);
      narration.remove();
      host.remove();
    },
  };

  function placeHighlight(): void {
    const box = ui.highlight;
    if (!highlightTarget || !highlightTarget.isConnected) {
      box.hidden = true;
      return;
    }
    const rect = highlightTarget.getBoundingClientRect();
    box.hidden = false;
    box.style.top = `${rect.top}px`;
    box.style.left = `${rect.left}px`;
    box.style.width = `${Math.max(rect.width, 8)}px`;
    box.style.height = `${Math.max(rect.height, 8)}px`;
  }

  render();
  return hud;
}

function disabledHud(): FannyHud {
  return {
    enabled: false,
    hooks: {},
    pace: 'fast',
    setPace() {},
    waitPaceGate() {
      return Promise.resolve();
    },
    demoLoop: false,
    run(work) {
      return work(new AbortController().signal);
    },
    pause() {},
    resume() {},
    step() {},
    stop() {},
    dismiss() {},
    destroy() {},
  };
}

function applyNarrationChrome(el: HTMLElement): void {
  el.style.setProperty('all', 'initial', 'important');
  el.style.setProperty('position', 'fixed', 'important');
  el.style.setProperty('z-index', '2147483645', 'important');
  el.style.setProperty('left', '50%', 'important');
  el.style.setProperty('transform', 'translateX(-50%)', 'important');
  el.style.setProperty(
    'bottom',
    'max(16px, env(safe-area-inset-bottom, 0px))',
    'important',
  );
  el.style.setProperty(
    'max-width',
    'min(420px, calc(100vw - 32px))',
    'important',
  );
  el.style.setProperty('padding', '10px 16px', 'important');
  el.style.setProperty('border-radius', '8px', 'important');
  el.style.setProperty('background', 'rgba(27, 31, 36, 0.88)', 'important');
  el.style.setProperty('color', '#f4f1ea', 'important');
  el.style.setProperty(
    'font',
    '650 14px/1.35 ui-sans-serif, system-ui, sans-serif',
    'important',
  );
  el.style.setProperty('text-align', 'center', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
  el.style.setProperty('box-sizing', 'border-box', 'important');
}

function isNarrow(doc: Document): boolean {
  const view = doc.defaultView;
  if (typeof view?.matchMedia !== 'function') return false;
  return view.matchMedia(NARROW_QUERY).matches === true;
}

function countOutcomes(steps: StepRunResult[]): OutcomeCounts {
  const counts: OutcomeCounts = {
    success: 0,
    failed: 0,
    blocked: 0,
    skipped: 0,
    flaky: 0,
  };
  for (const step of steps) counts[step.outcome] += 1;
  return counts;
}

function batchStatus(summaries: FlowSummary[]): FlowRunStatus {
  if (summaries.some((flow) => flow.status === 'cancelled')) {
    return 'cancelled';
  }
  if (summaries.some((flow) => flow.status === 'fail')) return 'fail';
  return 'pass';
}

function formatCounts(counts: OutcomeCounts): string {
  const parts: string[] = [];
  for (const key of [
    'success',
    'failed',
    'flaky',
    'blocked',
    'skipped',
  ] as StepOutcome[]) {
    const n = counts[key];
    if (n > 0) parts.push(`${n} ${key}`);
  }
  return parts.join(', ');
}

function summaryRow(doc: Document, summary: FlowSummary): HTMLElement {
  const row = doc.createElement('li');
  row.dataset.hudFlowSummary = summary.status;
  const counts = formatCounts(summary.counts);
  row.textContent = counts
    ? `${summary.status} · ${summary.name} · ${counts}`
    : `${summary.status} · ${summary.name}`;
  return row;
}

/** Prefer pointerup for touch, and ignore the synthetic click that follows. */
function bindPress(el: HTMLElement, handler: () => void): void {
  let armed = false;
  el.addEventListener(
    'pointerup',
    (event) => {
      if (event.button != null && event.button !== 0) return;
      if ((el as HTMLButtonElement).disabled) return;
      armed = true;
      handler();
      // Swallow the following click so Pause/Resume does not toggle twice.
      el.ownerDocument.defaultView?.setTimeout(() => {
        armed = false;
      }, 400);
    },
    { passive: true },
  );
  el.addEventListener('click', (event) => {
    if (armed) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if ((el as HTMLButtonElement).disabled) return;
    handler();
  });
}

function findTarget(step: FannyStep, doc: Document): Element | undefined {
  const params = { ...step.params };
  if (step.action === 'ui.enterText') delete params.text;
  const selector =
    typeof step.extensions?.web?.selector === 'string'
      ? step.extensions.web.selector
      : undefined;
  const role =
    !selector && typeof step.extensions?.web?.role === 'string'
      ? step.extensions.web.role
      : undefined;
  try {
    const found = findElements(params, {
      root: doc,
      selector,
      role,
      requireVisible: false,
    });
    return found.picked;
  } catch {
    return undefined;
  }
}

function resultRow(doc: Document, step: StepRunResult): HTMLElement {
  const row = doc.createElement('li');
  row.dataset.hudResult = step.stepId;
  const detail = displayDetail(step);
  row.textContent = detail
    ? `${step.outcome} · ${step.action} · ${detail}`
    : `${step.outcome} · ${step.action}`;
  return row;
}

function displayDetail(step: StepRunResult): string {
  const text = step.result.text;
  if (typeof text === 'string' && text.length > 0) {
    return step.result.sensitive === true ? PASSWORD_MASK : text;
  }
  return step.stepName;
}

function applyHostChrome(host: HTMLElement, visible: boolean): void {
  const view = host.ownerDocument.defaultView;
  const narrow =
    typeof view?.matchMedia === 'function'
      ? view.matchMedia(NARROW_QUERY).matches === true
      : false;
  host.style.setProperty('all', 'initial', 'important');
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('z-index', '2147483646', 'important');
  host.style.setProperty('display', visible ? 'block' : 'none', 'important');
  host.style.setProperty('pointer-events', 'auto', 'important');
  if (narrow) {
    host.style.setProperty(
      'top',
      'max(8px, env(safe-area-inset-top, 0px))',
      'important',
    );
    host.style.setProperty('left', '8px', 'important');
    host.style.setProperty('right', '8px', 'important');
    host.style.setProperty('bottom', 'auto', 'important');
    host.style.setProperty('width', 'auto', 'important');
  } else {
    host.style.setProperty('top', 'auto', 'important');
    host.style.setProperty('left', 'auto', 'important');
    host.style.setProperty('right', '16px', 'important');
    host.style.setProperty(
      'bottom',
      'max(16px, env(safe-area-inset-bottom, 0px))',
      'important',
    );
    host.style.setProperty('width', 'auto', 'important');
  }
}

function styleSheet(doc: Document): HTMLStyleElement {
  const style = doc.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .panel {
      box-sizing: border-box;
      width: 280px;
      max-width: 100%;
      padding: 12px;
      border: 1px solid #2c333a;
      border-radius: 10px;
      background: #1b1f24;
      color: #f4f1ea;
      font: 12px/1.4 ui-sans-serif, system-ui, sans-serif;
    }
    @media (max-width: 480px) {
      .panel {
        width: 100%;
        max-height: min(42vh, 280px);
        overflow: auto;
        -webkit-overflow-scrolling: touch;
      }
    }
    .flow { font-weight: 650; margin: 0 0 4px; }
    .meta { margin: 0; color: #c5ced6; }
    ol {
      margin: 8px 0;
      padding: 0;
      list-style: none;
      max-height: 120px;
      overflow: auto;
    }
    @media (max-width: 480px) {
      ol { max-height: 96px; }
    }
    li { padding: 2px 0; color: #e6edf2; }
    .controls { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      font: inherit;
      color: #1b1f24;
      background: #f4f1ea;
      border: 1px solid #f4f1ea;
      border-radius: 6px;
      padding: 8px 12px;
      min-height: 44px;
      min-width: 44px;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
    }
    button:focus-visible {
      outline: 2px solid #7eb6ff;
      outline-offset: 2px;
    }
    button:disabled { opacity: 0.45; cursor: default; }
    textarea {
      box-sizing: border-box;
      width: 100%;
      margin-top: 8px;
      font: 11px/1.35 ui-monospace, monospace;
      color: #1b1f24;
      background: #f4f1ea;
      border: 0;
      border-radius: 6px;
      padding: 6px;
      resize: vertical;
    }
    .recorder { margin-top: 8px; }
    .highlight {
      position: fixed;
      pointer-events: none;
      border: 2px solid #f0b429;
      border-radius: 4px;
      box-sizing: border-box;
      opacity: 1;
      transition: opacity 0.14s linear;
    }
    .highlight.fade { opacity: 0; }
    .highlight.tap-cue {
      box-shadow: 0 0 0 6px rgba(240, 180, 41, 0.35);
    }
    .pace {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 0 0 8px;
    }
    .pace button {
      min-height: 36px;
      padding: 6px 10px;
      background: transparent;
      color: #f4f1ea;
      border-color: #5a6570;
    }
    .pace button.selected,
    .pace button[aria-pressed="true"] {
      background: #f4f1ea;
      color: #1b1f24;
      border-color: #f4f1ea;
    }
  `;
  return style;
}

function panel(
  doc: Document,
  recorder: boolean,
  paceControl: boolean,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
    <div class="highlight" data-hud-highlight hidden></div>
    <section class="panel" role="region" aria-label="Fanny run">
      <p class="flow" data-hud-flow></p>
      <p class="meta"><span data-hud-action></span> · <span data-hud-status></span></p>
      <div class="pace" data-hud-pace role="group" aria-label="Pace"${paceControl ? '' : ' hidden'}>
        <button type="button" data-pace="follow">Follow</button>
        <button type="button" data-pace="fast">Fast</button>
        <button type="button" data-pace="demo">Demo</button>
      </div>
      <ol data-hud-results></ol>
      <div class="controls">
        <button type="button" data-hud-pause>Pause</button>
        <button type="button" data-hud-step>Step</button>
        <button type="button" data-hud-stop>Stop</button>
        <button type="button" data-hud-details hidden>Details</button>
        <button type="button" data-hud-close hidden>Close</button>
      </div>
    <div class="recorder" data-hud-recorder hidden>
        <div class="controls">
          <button type="button" data-hud-record>Record</button>
          <button type="button" data-hud-copy>Copy</button>
          <button type="button" data-hud-download>Download</button>
          <button type="button" data-hud-accept hidden>Add waits</button>
        </div>
        <p class="meta" data-hud-suggestions hidden></p>
        <textarea data-hud-json readonly rows="8" aria-label="Recorded flow JSON"></textarea>
      </div>
    </section>
  `;
  const block = wrap.querySelector('[data-hud-recorder]') as HTMLElement | null;
  if (block) block.hidden = !recorder;
  return wrap;
}

function bindUi(shadow: ShadowRoot) {
  return {
    flow: shadow.querySelector('[data-hud-flow]') as HTMLElement,
    action: shadow.querySelector('[data-hud-action]') as HTMLElement,
    status: shadow.querySelector('[data-hud-status]') as HTMLElement,
    results: shadow.querySelector('[data-hud-results]') as HTMLOListElement,
    pace: shadow.querySelector('[data-hud-pace]') as HTMLElement | null,
    pause: shadow.querySelector('[data-hud-pause]') as HTMLButtonElement,
    step: shadow.querySelector('[data-hud-step]') as HTMLButtonElement,
    stop: shadow.querySelector('[data-hud-stop]') as HTMLButtonElement,
    details: shadow.querySelector('[data-hud-details]') as HTMLButtonElement,
    close: shadow.querySelector('[data-hud-close]') as HTMLButtonElement,
    highlight: shadow.querySelector('[data-hud-highlight]') as HTMLElement,
    recorder: shadow.querySelector('[data-hud-recorder]') as HTMLElement | null,
    record: shadow.querySelector(
      '[data-hud-record]',
    ) as HTMLButtonElement | null,
    copy: shadow.querySelector('[data-hud-copy]') as HTMLButtonElement | null,
    download: shadow.querySelector(
      '[data-hud-download]',
    ) as HTMLButtonElement | null,
    accept: shadow.querySelector(
      '[data-hud-accept]',
    ) as HTMLButtonElement | null,
    suggestions: shadow.querySelector(
      '[data-hud-suggestions]',
    ) as HTMLElement | null,
    json: shadow.querySelector('[data-hud-json]') as HTMLTextAreaElement,
  };
}
