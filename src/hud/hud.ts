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
import type { FannyFlow, FannyStep } from '../types.js';
import { createA11yXrayOverlay } from './a11y-xray.js';
import { createFinderInspectorOverlay } from './finder-inspector.js';
import { createGhostFingerOverlay, ghostFingerActive } from './ghost-finger.js';
import {
  iconAccessibilityNew,
  iconAssessment,
  iconBackHand,
  iconCheck,
  iconCircle,
  iconClose,
  iconExpandLess,
  iconExpandMore,
  iconMore,
  iconPause,
  iconPlay,
  iconRefresh,
  iconReplay,
  iconSearch,
  iconSpeed,
  iconStop,
  iconTune,
  setIcon,
} from './icons.js';
import { createHudRecorder, type HudRecorder } from './recorder.js';
import { HudColors, HudMetrics, HUD_SURFACE_ALPHA } from './theme.js';

const HOST_ATTR = 'data-fanny-hud';
const NARRATION_ATTR = 'data-fanny-narration';
/** Approx. Flutter `shortestSide < 600` for portrait phones. */
const NARROW_QUERY = '(max-width: 599px)';
/** Reserve space under the page so a bottom-docked HUD does not cover content. */
const PAGE_INSET_PROP = 'padding-bottom';
/** Flutter: decoration color = overlaySurface @ surface alpha (not Opacity). */
const OVERLAY_BG = (() => {
  const hex = HudColors.overlaySurface.replace('#', '');
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${HUD_SURFACE_ALPHA})`;
})();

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

export type HudRecoveryAction =
  'retry' | 'continue' | 'rerun' | 'view' | 'close';

export type FannyHud = {
  readonly enabled: boolean;
  readonly hooks: RunnerHooks;
  /** Current pace (mutable when `paceControl` is on). */
  pace: UiFlowPace;
  setPace(pace: UiFlowPace): void;
  /** Ghost finger preference (Follow only; Demo forces on, Fast forces off). */
  showGhostFinger: boolean;
  setShowGhostFinger(on: boolean): void;
  /** Pause/step gate for runner and DOM pace delays. */
  waitPaceGate(signal: AbortSignal): Promise<void>;
  /** Demo loop flag (ignored unless pace is `demo`). */
  demoLoop: boolean;
  run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T>;
  pause(): void;
  resume(): void;
  step(): void;
  stop(): void;
  /**
   * Run All position shown on the bar, matching Flutter's batch badge
   * (`1/N`) and passed tally. Pass `null` for a single-flow run.
   */
  setBatch(
    progress: { index: number; total: number; passed: number } | null,
  ): void;
  /** Hide the HUD after a run. Available when the runner is idle. */
  dismiss(): void;
  /** Show the recorder chip and start capturing taps and typing. */
  beginRecording(): void;
  /**
   * Keep a failed bar up until Retry, Continue, Rerun, View results, or
   * Close. Matches the Flutter error actions on `UiFlowHud`.
   */
  awaitRecovery(): Promise<HudRecoveryAction>;
  /** Drop the finished summary and seed the step list before a resumed run. */
  prepareResume(steps: StepRunResult[]): void;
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
  let showGhostFinger = true;
  let demoLoop = Boolean(options.demoLoop);
  const timingOverrides = options.paceTimings;
  let inspecting = false;
  let a11yXray = false;

  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.hidden = !options.recorder;
  applyHostChrome(host, Boolean(options.recorder), undefined);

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
  applyNarrationChrome(narration, false);
  doc.body.append(narration);

  const ui = bindUi(shadow);
  const ghost = createGhostFingerOverlay(doc);
  const inspector = createFinderInspectorOverlay(doc, {
    onExit: () => {
      inspecting = false;
      inspector.setActive(false);
      render();
    },
  });
  const xray = createA11yXrayOverlay(doc, {
    onExit: () => {
      a11yXray = false;
      xray.setActive(false);
      render();
    },
  });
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
  let toolsOpen = false;
  let expandedBeforePause = true;
  let collapsedByPause = false;
  let currentStepIndex = 0;
  let currentStepTotal = 0;
  let awaitingRecovery = false;
  let moreOpen = false;
  let recoveryResolve: ((action: HudRecoveryAction) => void) | undefined;
  let lastRun: FlowEndEvent['result'] | undefined;
  let copyNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  let currentFlow: FannyFlow | undefined;
  let currentStepLabel = '';
  let liveCaptionText = '';
  let stopping = false;
  let batch: { index: number; total: number; passed: number } | null = null;
  /** After a drag, pin the host by its bottom edge so expand grows upward. */
  let dragOrigin: { left: number; bottom: number } | undefined;

  const setNarration = (text: string | null): void => {
    const next = text?.trim() ? text : null;
    if (!next) {
      narration.hidden = true;
      narration.textContent = '';
      // `all: initial` defeats the [hidden] UA rule — force display:none.
      applyNarrationChrome(narration, false);
      return;
    }
    narration.hidden = false;
    narration.textContent = next;
    applyNarrationChrome(narration, true);
  };

  const statusLabel = (): string => {
    if (!running) return ui.status.dataset.final || 'idle';
    if (paused) return 'Paused';
    return ui.status.dataset.live || 'running';
  };

  const finishedLabel = (): string => {
    const status = batchStatus(flowSummaries);
    if (status === 'pass') {
      const steps = flowSummaries.reduce(
        (n, flow) =>
          n +
          flow.counts.success +
          flow.counts.failed +
          flow.counts.flaky +
          flow.counts.blocked +
          flow.counts.skipped,
        0,
      );
      return `Passed (${steps} steps)`;
    }
    if (status === 'cancelled') return 'Cancelled';
    const failedAt = results.findIndex((step) => step.outcome === 'failed');
    if (failedAt >= 0) return `Failed at ${failedAt + 1}`;
    return 'Finished';
  };

  const render = (): void => {
    const showingSummary =
      awaitingRecovery || (!running && flowSummaries.length > 0);
    const failedSummary =
      showingSummary && batchStatus(flowSummaries) === 'fail';
    const recovering = awaitingRecovery && failedSummary;
    const narrow = isNarrow(doc);
    const flowName = ui.flow.dataset.name || '—';
    const action = ui.action.dataset.value || '—';

    if (showingSummary) {
      const summaryName =
        flowSummaries.length === 1 ? flowSummaries[0]!.name : 'Finished';
      ui.flow.textContent = summaryName;
      ui.flow.dataset.name = summaryName;
      ui.badge.textContent =
        flowSummaries.length === 1 ? '1 flow' : `${flowSummaries.length} flows`;
      ui.badge.hidden = false;
      ui.progressText.textContent = '';
      ui.progressText.hidden = true;
      ui.detail.textContent = finishedLabel();
      ui.detail.hidden = false;
      ui.status.textContent = batchStatus(flowSummaries);
      setIcon(
        ui.statusIcon,
        batchStatus(flowSummaries) === 'pass' ? iconCheck : iconClose,
      );
      ui.results.replaceChildren(
        ...flowSummaries.map((summary) => summaryRow(doc, summary)),
      );
      const showPanel = expanded && !toolsOpen;
      ui.stepsPanel.hidden = !showPanel;
      ui.results.hidden = false;
      setNarration(null);
      liveCaptionText = '';
      ui.liveCaption.hidden = true;
    } else {
      ui.flow.textContent = flowName;
      const progress =
        currentStepTotal > 0
          ? `${Math.min(currentStepIndex + 1, currentStepTotal)}/${currentStepTotal}`
          : '';
      if (batch && batch.total > 0) {
        ui.badge.textContent = `${batch.index + 1}/${batch.total}`;
        ui.badge.hidden = false;
      } else {
        ui.badge.hidden = true;
      }
      // Single ellipsis line: name · N/M · detail (Flutter `_HudLiveStatus`).
      ui.progressText.textContent = progress ? ` · ${progress}` : '';
      ui.progressText.hidden = !progress;
      const stepLabel = currentStepLabel || action;
      let detail = '';
      if (stopping) detail = 'Stopping…';
      else if (paused) detail = 'Paused';
      else if (stepLabel && stepLabel !== '—') detail = stepLabel;
      if (!stopping && !paused && currentPace === 'fast' && running && detail) {
        detail = `Fast · ${detail}`;
      }
      if (batch && batch.passed > 0) {
        detail = detail
          ? `${detail} · ${batch.passed} passed`
          : `${batch.passed} passed`;
      }
      // On narrow bars Flutter drops the trailing detail to avoid double truncation.
      if (detail && !narrow) {
        ui.detail.textContent = ` · ${detail}`;
        ui.detail.hidden = false;
      } else {
        ui.detail.textContent = '';
        ui.detail.hidden = true;
      }
      ui.status.textContent = statusLabel();
      setIcon(ui.statusIcon, iconCircle);
      ui.results.replaceChildren(
        ...stepListRows(doc, currentFlow, results, currentStepIndex, running),
      );
      ui.stepsPanel.hidden = !expanded || toolsOpen;
      ui.results.hidden = false;
      if (!expanded && currentPace === 'follow' && running && liveCaptionText) {
        ui.liveCaption.textContent = liveCaptionText;
        ui.liveCaption.hidden = false;
      } else {
        ui.liveCaption.hidden = true;
      }
    }

    setIcon(ui.chevron, expanded ? iconExpandMore : iconExpandLess);
    ui.chevron.setAttribute(
      'aria-label',
      expanded ? 'Collapse list' : 'Expand list',
    );
    ui.toolsPanel.hidden = !toolsOpen;
    ui.tools.setAttribute('aria-pressed', toolsOpen ? 'true' : 'false');
    ui.tools.classList.toggle('active', toolsOpen);
    setIcon(ui.tools, iconTune);
    syncToolsPanel();
    ghost.setVisible(ghostFingerActive(currentPace, showGhostFinger));

    ui.pause.disabled = !running;
    ui.pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    ui.pause.title = paused ? 'Resume' : 'Pause';
    setIcon(ui.pause, paused ? iconPlay : iconPause);
    ui.pause.hidden = showingSummary;
    ui.stop.disabled = !running || stopping;
    ui.stop.hidden = showingSummary;
    setIcon(ui.stop, iconStop);
    setIcon(ui.retry, iconRefresh);
    setIcon(ui.view, iconAssessment);
    setIcon(ui.more, iconMore);
    setIcon(ui.rerun, iconReplay);
    // Finished chrome keeps Tools, matching Flutter. Narrow still hides the
    // chevron so the trailing actions stay on screen.
    ui.tools.hidden = false;
    ui.chevron.hidden = showingSummary && narrow;
    ui.retry.hidden = !recovering;
    ui.view.hidden = !recovering;
    ui.more.hidden = !recovering;
    ui.rerun.hidden = !(showingSummary && !failedSummary && awaitingRecovery);
    ui.moreMenu.hidden = !(recovering && moreOpen);
    ui.close.hidden = !showingSummary || recovering;
    ui.close.disabled = ui.close.hidden;
    ui.close.classList.toggle('text-btn', showingSummary && narrow);
    if (showingSummary && narrow) {
      ui.close.textContent = 'Close';
    } else {
      setIcon(ui.close, iconClose);
    }

    const progressValue =
      currentStepTotal > 0
        ? Math.min(currentStepIndex + 1, currentStepTotal) / currentStepTotal
        : showingSummary
          ? 1
          : 0;
    ui.progress.style.width = `${Math.round(progressValue * 100)}%`;
    ui.progressTrack.hidden = !(running || showingSummary);

    if (ui.pace) {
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
      // Flutter shows the recording chip only while a recording is open.
      // The idle Record button stays available before a run starts.
      const idleRecorder =
        !running && !awaitingRecovery && flowSummaries.length === 0;
      ui.recorder.hidden = !(recorder.recording || idleRecorder);
      ui.record.textContent = recorder.recording ? 'Stop recording' : 'Record';
      ui.json.value = recorder.catalogJson();
      const suggested = recorder.suggestions();
      ui.suggestions.hidden = suggested.length === 0;
      ui.suggestions.textContent = suggested.length
        ? `Suggested waits: ${suggested.map((step) => step.params.identifier).join(', ')}`
        : '';
      ui.accept.hidden = suggested.length === 0;
    } else if (ui.recorder) {
      ui.recorder.hidden = true;
    }
    // Legacy aliases used by older tests / e2e text queries.
    ui.action.textContent = showingSummary
      ? flowSummaries.length === 1
        ? '1 flow'
        : `${flowSummaries.length} flows`
      : action;
    if (ui.details) {
      ui.details.hidden = !(showingSummary && narrow);
      ui.details.textContent = expanded ? 'Hide' : 'Details';
      if (ui.details.hidden) ui.details.removeAttribute('aria-label');
    }
    placeHighlight();
    applyHostChrome(host, !host.hidden, dragOrigin);
    clampOpenPanels(host, shadow);
    syncPageInset();
    void narrow;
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
    const panelEl = shadow.querySelector('.shell') as HTMLElement | null;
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
        currentFlow = event.flow;
      }
      ui.flow.dataset.name = event.flow.name;
      ui.action.dataset.value = event.step.action;
      currentStepLabel = event.step.name?.trim() || event.step.action;
      ui.status.dataset.live = 'running';
      ui.status.dataset.final = '';
      currentStepIndex = event.index;
      currentStepTotal = event.flow.steps.length;
      liveCaptionText = `Step ${event.index + 1}/${event.flow.steps.length} · ${
        event.step.name?.trim() || event.step.action
      }`;
      if (highlightFadeTimer) {
        clearTimeout(highlightFadeTimer);
        highlightFadeTimer = undefined;
      }
      ui.highlight.classList.remove('fade');
      ui.highlight.classList.toggle(
        'tap-cue',
        currentPace === 'demo' &&
          event.step.action === 'ui.tap' &&
          !ghostFingerActive(currentPace, showGhostFinger),
      );
      highlightTarget = findTarget(event.step, doc);
      running = true;
      host.hidden = false;
      applyHostChrome(host, true, dragOrigin);
      if (currentPace === 'demo') {
        setNarration(demoNarration(event.step));
      } else {
        setNarration(null);
      }
      render();
      placeGhostAtTarget();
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
      placeGhostAtTarget();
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
        ghost.hide();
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
      ghost.hide();
      setNarration(null);
      ui.status.dataset.final = event.result.status;
      results = event.result.steps;
      lastRun = event.result;
      currentFlow = event.result.flow;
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

  const finishRecovery = (action: HudRecoveryAction): void => {
    if (!awaitingRecovery && !recoveryResolve) return;
    awaitingRecovery = false;
    moreOpen = false;
    const resolve = recoveryResolve;
    recoveryResolve = undefined;
    if (action === 'close' || action === 'view') {
      running = false;
      host.hidden = true;
      applyHostChrome(host, false, dragOrigin);
      clearPageInset();
    }
    render();
    resolve?.(action);
  };

  const onPause = () => {
    if (paused) hud.resume();
    else hud.pause();
  };
  bindPress(ui.pause, onPause);
  bindPress(ui.stop, () => hud.stop());
  bindPress(ui.close, () => {
    if (awaitingRecovery) finishRecovery('close');
    else hud.dismiss();
  });
  bindPress(ui.retry, () => finishRecovery('retry'));
  bindPress(ui.view, () => finishRecovery('view'));
  bindPress(ui.rerun, () => finishRecovery('rerun'));
  bindPress(ui.more, () => {
    moreOpen = !moreOpen;
    render();
  });
  bindPress(ui.continueFrom, () => finishRecovery('continue'));
  bindPress(ui.rerunMenu, () => finishRecovery('rerun'));
  bindPress(ui.copyFailure, () => {
    moreOpen = false;
    const report = failureReport(lastRun);
    if (report) {
      void doc.defaultView?.navigator.clipboard?.writeText(report);
      setNarration('Failure report copied');
      if (copyNoticeTimer) clearTimeout(copyNoticeTimer);
      copyNoticeTimer = setTimeout(() => setNarration(null), 2000);
    }
    render();
  });
  bindPress(ui.moreClose, () => finishRecovery('close'));
  bindPress(ui.tools, () => {
    toolsOpen = !toolsOpen;
    if (toolsOpen) {
      expanded = false;
      collapsedByPause = false;
    }
    render();
  });
  // Chevron lives inside the status hit (Flutter `_HudLiveStatus`); the hit
  // toggles expand — no separate chevron control.
  bindPress(ui.statusHit, () => {
    expanded = !expanded;
    if (expanded) {
      toolsOpen = false;
      collapsedByPause = false;
    }
    render();
  });
  if (ui.details) {
    bindPress(ui.details, () => {
      expanded = !expanded;
      render();
    });
  }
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
  if (ui.inspectToggle) {
    bindPress(ui.inspectToggle, () => {
      inspecting = !inspecting;
      if (inspecting) {
        a11yXray = false;
        xray.setActive(false);
        toolsOpen = false;
        inspector.setActive(true);
      } else {
        inspector.setActive(false);
      }
      render();
    });
  }
  if (ui.a11yToggle) {
    bindPress(ui.a11yToggle, () => {
      a11yXray = !a11yXray;
      if (a11yXray) {
        inspecting = false;
        inspector.setActive(false);
        toolsOpen = false;
        xray.setActive(true);
      } else {
        xray.setActive(false);
      }
      render();
    });
  }
  if (ui.ghost) {
    for (const button of ui.ghost.querySelectorAll('button')) {
      bindPress(button as HTMLElement, () => {
        if (currentPace !== 'follow') return;
        const value = button.getAttribute('data-ghost');
        if (value === 'on' || value === 'off') {
          showGhostFinger = value === 'on';
          render();
        }
      });
    }
  }
  // Drag the HUD by the grip (Flutter drag rail).
  {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const view = doc.defaultView;
      if (!view) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const box = visibleViewport(view);
      const width = host.getBoundingClientRect().width;
      const height = host.getBoundingClientRect().height;
      const maxLeft = box.offsetLeft + box.width - width - HudMetrics.edgeInset;
      const maxTop =
        box.offsetTop +
        box.height -
        Math.min(height, HudMetrics.barHeight) -
        HudMetrics.edgeInset;
      const left = Math.min(
        Math.max(box.offsetLeft + HudMetrics.edgeInset, originLeft + dx),
        Math.max(box.offsetLeft + HudMetrics.edgeInset, maxLeft),
      );
      const top = Math.min(
        Math.max(box.offsetTop + HudMetrics.edgeInset, originTop + dy),
        Math.max(box.offsetTop + HudMetrics.edgeInset, maxTop),
      );
      dragOrigin = {
        left,
        bottom: view.innerHeight - (top + height),
      };
      applyHostChrome(host, !host.hidden, dragOrigin);
    };
    const onUp = () => {
      dragging = false;
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerup', onUp);
    };
    ui.grip.addEventListener('pointerdown', (event) => {
      if (event.button != null && event.button !== 0) return;
      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      const rect = host.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      doc.addEventListener('pointermove', onMove);
      doc.addEventListener('pointerup', onUp);
    });
  }
  if (ui.record) {
    bindPress(ui.record, () => {
      if (!recorder) return;
      if (recorder.recording) recorder.stop();
      else recorder.start();
      host.hidden = false;
      applyHostChrome(host, true, dragOrigin);
      clampOpenPanels(host, shadow);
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
    applyHostChrome(host, !host.hidden, dragOrigin);
    clampOpenPanels(host, shadow);
    placeHighlight();
    syncPageInset();
  };
  doc.defaultView?.addEventListener('scroll', onViewport, true);
  doc.defaultView?.addEventListener('resize', onViewport);
  doc.defaultView?.visualViewport?.addEventListener('resize', onViewport);
  doc.defaultView?.visualViewport?.addEventListener('scroll', onViewport);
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
      if (pace === 'fast') ghost.hide();
      render();
    },
    get showGhostFinger() {
      return showGhostFinger;
    },
    setShowGhostFinger(on) {
      showGhostFinger = on;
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
      awaitingRecovery = false;
      moreOpen = false;
      results = [];
      flowSummaries = [];
      currentFlow = undefined;
      currentStepLabel = '';
      expanded = !isNarrow(doc);
      running = true;
      stopping = false;
      host.hidden = false;
      applyHostChrome(host, true, dragOrigin);
      ui.status.dataset.final = '';
      ui.status.dataset.live = paused ? 'paused' : 'running';
      ui.flow.dataset.name = '';
      ui.action.dataset.value = '';
      currentStepIndex = 0;
      currentStepTotal = 0;
      liveCaptionText = '';
      toolsOpen = false;
      setNarration(null);
      render();
      try {
        let value: Awaited<ReturnType<typeof work>>;
        do {
          results = [];
          flowSummaries = [];
          currentFlow = undefined;
          value = await work(controller.signal);
          if (controller.signal.aborted) break;
        } while (demoLoop && currentPace === 'demo');
        return value;
      } finally {
        running = false;
        stopping = false;
        highlightTarget = undefined;
        controller = undefined;
        ui.action.dataset.value = '';
        setNarration(null);
        blurActive();
        // On narrow screens start collapsed so the finished bar stays short.
        if (isNarrow(doc)) expanded = false;
        toolsOpen = false;
        render();
      }
    },
    pause() {
      paused = true;
      stepOnce = false;
      if (!collapsedByPause) {
        expandedBeforePause = expanded;
        expanded = false;
        collapsedByPause = true;
        toolsOpen = false;
      }
      render();
    },
    resume() {
      paused = false;
      stepOnce = false;
      if (collapsedByPause) {
        expanded = expandedBeforePause;
        collapsedByPause = false;
      }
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
    setBatch(progress) {
      batch = progress;
      render();
    },
    stop() {
      paused = false;
      stepOnce = false;
      stopping = true;
      // Stop unhides Close in the same slot; swallow only the next click
      // that lands on Close (ghost click from this tap).
      const swallow = (event: Event) => {
        const path =
          typeof event.composedPath === 'function' ? event.composedPath() : [];
        if (!path.includes(ui.close)) return;
        event.preventDefault();
        event.stopPropagation();
        doc.removeEventListener('click', swallow, true);
      };
      doc.addEventListener('click', swallow, true);
      doc.defaultView?.setTimeout(() => {
        doc.removeEventListener('click', swallow, true);
      }, 400);
      controller?.abort();
      release();
      render();
    },
    awaitRecovery() {
      if (flowSummaries.length === 0) return Promise.resolve('close');
      awaitingRecovery = true;
      moreOpen = false;
      render();
      return new Promise((resolve) => {
        recoveryResolve = resolve;
        const signal = controller?.signal;
        if (!signal) return;
        if (signal.aborted) {
          finishRecovery('close');
          return;
        }
        signal.addEventListener(
          'abort',
          () => {
            if (awaitingRecovery) finishRecovery('close');
          },
          { once: true },
        );
      });
    },
    prepareResume(steps) {
      results = [...steps];
      flowSummaries = [];
      awaitingRecovery = false;
      moreOpen = false;
      running = true;
      host.hidden = false;
      render();
    },
    dismiss() {
      if (running && !awaitingRecovery) return;
      if (awaitingRecovery) {
        finishRecovery('close');
        return;
      }
      host.hidden = true;
      applyHostChrome(host, false, dragOrigin);
      clearPageInset();
      blurActive();
    },
    beginRecording() {
      if (!recorder || running) return;
      if (!recorder.recording) recorder.start();
      host.hidden = false;
      applyHostChrome(host, true, dragOrigin);
      clampOpenPanels(host, shadow);
      render();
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
      doc.defaultView?.visualViewport?.removeEventListener(
        'resize',
        onViewport,
      );
      doc.defaultView?.visualViewport?.removeEventListener(
        'scroll',
        onViewport,
      );
      narrowMq?.removeEventListener?.('change', onViewport);
      inspector.destroy();
      xray.destroy();
      ghost.destroy();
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
    // Flutter `UiFlowHighlightOverlay` inflates the target rect by 4px.
    const pad = HudMetrics.highlightPad;
    const rect = highlightTarget.getBoundingClientRect();
    box.hidden = false;
    box.style.top = `${rect.top - pad}px`;
    box.style.left = `${rect.left - pad}px`;
    box.style.width = `${Math.max(rect.width + pad * 2, 8)}px`;
    box.style.height = `${Math.max(rect.height + pad * 2, 8)}px`;
  }

  function placeGhostAtTarget(): void {
    if (!ghostFingerActive(currentPace, showGhostFinger)) {
      ghost.hide();
      return;
    }
    if (!highlightTarget || !highlightTarget.isConnected) {
      ghost.hide();
      return;
    }
    const rect = highlightTarget.getBoundingClientRect();
    ghost.showAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function syncToolsPanel(): void {
    if (ui.inspectToggle) {
      ui.inspectToggle.classList.toggle('active', inspecting);
      ui.inspectToggle.setAttribute(
        'aria-pressed',
        inspecting ? 'true' : 'false',
      );
      const label = ui.inspectToggle.querySelector('[data-tools-label]');
      if (label) {
        label.textContent = inspecting ? 'Exit Inspect' : 'Inspect finders';
      }
      const icon = ui.inspectToggle.querySelector('[data-tools-icon]');
      if (icon instanceof HTMLElement) setIcon(icon, iconSearch);
      const check = ui.inspectToggle.querySelector('[data-tools-check]');
      if (check instanceof HTMLElement) {
        check.hidden = !inspecting;
        if (inspecting) setIcon(check, iconCheck);
      }
    }
    if (ui.a11yToggle) {
      ui.a11yToggle.classList.toggle('active', a11yXray);
      ui.a11yToggle.setAttribute('aria-pressed', a11yXray ? 'true' : 'false');
      const label = ui.a11yToggle.querySelector('[data-tools-label]');
      if (label) {
        label.textContent = a11yXray
          ? 'Exit A11y X-Ray'
          : 'Accessibility X-Ray';
      }
      const icon = ui.a11yToggle.querySelector('[data-tools-icon]');
      if (icon instanceof HTMLElement) setIcon(icon, iconAccessibilityNew);
      const check = ui.a11yToggle.querySelector('[data-tools-check]');
      if (check instanceof HTMLElement) {
        check.hidden = !a11yXray;
        if (a11yXray) setIcon(check, iconCheck);
      }
    }
    if (ui.paceIcon) setIcon(ui.paceIcon, iconSpeed);
    if (ui.ghostIcon) setIcon(ui.ghostIcon, iconBackHand);
    if (ui.pace) {
      ui.pace.hidden = !showPace;
      const paceRow = ui.pace.closest(
        '[data-tools-pace-row]',
      ) as HTMLElement | null;
      if (paceRow) paceRow.hidden = !showPace;
      for (const button of ui.pace.querySelectorAll('button')) {
        const value = button.getAttribute('data-pace');
        const selected = value === currentPace;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      }
    }
    if (ui.ghost) {
      const followOnly = currentPace === 'follow';
      const demoFixed = currentPace === 'demo';
      const on = demoFixed || (followOnly && showGhostFinger);
      const ghostRow = ui.ghost.closest(
        '[data-tools-ghost-row]',
      ) as HTMLElement | null;
      if (ghostRow) {
        ghostRow.classList.toggle('muted', !followOnly);
        const label = ghostRow.querySelector('[data-tools-ghost-label]');
        if (label) {
          label.textContent = demoFixed
            ? 'Ghost finger (Demo)'
            : followOnly
              ? 'Ghost finger'
              : 'Ghost finger (Follow)';
        }
      }
      ui.ghost.classList.toggle('disabled', !followOnly);
      for (const button of ui.ghost.querySelectorAll('button')) {
        const value = button.getAttribute('data-ghost');
        const selected = (value === 'on' && on) || (value === 'off' && !on);
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', selected ? 'true' : 'false');
        (button as HTMLButtonElement).disabled = !followOnly;
      }
    }
  }

  render();
  return hud;
}

function failureReport(result: FlowEndEvent['result'] | undefined): string {
  if (!result) return '';
  const indexes = result.steps
    .map((step, index) =>
      step.outcome === 'failed' || step.outcome === 'blocked' ? index : -1,
    )
    .filter((index) => index >= 0);
  if (indexes.length === 0) return '';
  const lines = [
    'Fanny flow failure. Fix this step.',
    '',
    `Flow: ${result.flow.name}`,
    `id: ${result.flow.id}`,
    `layer: ${result.flow.layer} · domain: ${result.flow.domain}`,
    `seed: ${result.seed}`,
    '',
  ];
  for (const index of indexes) {
    const step = result.flow.steps[index];
    const recorded = result.steps[index];
    if (!step || !recorded) continue;
    lines.push(
      `Step ${index + 1}/${result.flow.steps.length} · ${recorded.outcome}`,
      `id: ${step.id}`,
      `name: ${step.name}`,
      `action: ${step.action}`,
    );
    if (recorded.error) {
      lines.push('', 'Error:', recorded.error);
    }
    lines.push('');
  }
  lines.push('Trace:');
  for (let i = 0; i < result.flow.steps.length; i++) {
    const name = result.flow.steps[i]?.name ?? '';
    const outcome = result.steps[i]?.outcome ?? 'not run';
    lines.push(`${i + 1}. ${name} — ${outcome}`);
  }
  return lines.join('\n').trimEnd();
}

function disabledHud(): FannyHud {
  return {
    enabled: false,
    hooks: {},
    pace: 'fast',
    setPace() {},
    showGhostFinger: true,
    setShowGhostFinger() {},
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
    setBatch() {},
    dismiss() {},
    beginRecording() {},
    awaitRecovery() {
      return Promise.resolve('close');
    },
    prepareResume() {},
    destroy() {},
  };
}

function applyNarrationChrome(el: HTMLElement, visible: boolean): void {
  el.style.setProperty('all', 'initial', 'important');
  el.style.setProperty('position', 'fixed', 'important');
  el.style.setProperty('z-index', '2147483645', 'important');
  el.style.setProperty('left', '50%', 'important');
  el.style.setProperty('transform', 'translateX(-50%)', 'important');
  el.style.setProperty(
    'bottom',
    `calc(${HudMetrics.edgeInset}px + env(safe-area-inset-bottom, 0px))`,
    'important',
  );
  el.style.setProperty(
    'max-width',
    'min(420px, calc(100vw - 32px))',
    'important',
  );
  el.style.setProperty(
    'border-radius',
    `${HudMetrics.radiusCompact}px`,
    'important',
  );
  el.style.setProperty('color', '#FFFFFF', 'important');
  el.style.setProperty(
    'font',
    '650 14px/1.35 ui-sans-serif, system-ui, sans-serif',
    'important',
  );
  el.style.setProperty('text-align', 'center', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
  el.style.setProperty('box-sizing', 'border-box', 'important');
  // `all: initial !important` overrides the [hidden] UA `display: none`,
  // so empty narration must set display explicitly or the padded dark
  // pill stays visible at the bottom centre.
  if (!visible) {
    el.style.setProperty('display', 'none', 'important');
    el.style.setProperty('padding', '0', 'important');
    el.style.setProperty('background', 'transparent', 'important');
    return;
  }
  el.style.setProperty('display', 'block', 'important');
  el.style.setProperty('padding', '12px 18px', 'important');
  el.style.setProperty('background', 'rgba(26, 26, 26, 0.78)', 'important');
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

function stepListRows(
  doc: Document,
  flow: FannyFlow | undefined,
  results: StepRunResult[],
  currentIndex: number,
  running: boolean,
): HTMLElement[] {
  if (!flow) {
    return results.map((step, index) =>
      resultRow(doc, step, index, results.length, running),
    );
  }
  return flow.steps.map((step, index) => {
    const done = results[index];
    if (done) {
      return resultRow(doc, done, index, results.length, false);
    }
    if (running && index === currentIndex) {
      return pendingRow(doc, step, index, 'running');
    }
    return pendingRow(doc, step, index, 'pending');
  });
}

function pendingRow(
  doc: Document,
  step: FannyStep,
  index: number,
  kind: 'pending' | 'running',
): HTMLElement {
  const row = doc.createElement('li');
  row.dataset.hudResult = step.id;
  row.dataset.hudOutcome = kind;
  if (kind === 'running') row.dataset.hudCurrent = '1';
  const left = doc.createElement('span');
  left.className = 'step-main';
  const mark = doc.createElement('span');
  mark.className = 'step-mark';
  mark.textContent = kind === 'running' ? '◉' : '○';
  left.append(
    doc.createTextNode(`${index + 1} `),
    mark,
    doc.createTextNode(` ${step.name || step.action}`),
  );
  const right = doc.createElement('span');
  right.className = 'step-meta';
  row.append(left, right);
  row.title = `${kind} · ${step.action}`;
  return row;
}

function resultRow(
  doc: Document,
  step: StepRunResult,
  index: number,
  _total: number,
  running: boolean,
): HTMLElement {
  const row = doc.createElement('li');
  row.dataset.hudResult = step.stepId;
  row.dataset.hudOutcome = step.outcome;
  const mark =
    step.outcome === 'success' || step.outcome === 'flaky'
      ? '✓'
      : step.outcome === 'failed' || step.outcome === 'blocked'
        ? '✕'
        : '○';
  const detail = displayDetail(step);
  const label = detail
    ? `${step.outcome} · ${step.action} · ${detail}`
    : `${step.outcome} · ${step.action}`;
  const duration =
    typeof step.durationMs === 'number'
      ? step.durationMs < 1000
        ? `${Math.round(step.durationMs)} ms`
        : `${(step.durationMs / 1000).toFixed(1)} s`
      : '';
  const left = doc.createElement('span');
  left.className = 'step-main';
  const markEl = doc.createElement('span');
  markEl.className = 'step-mark';
  markEl.textContent = mark;
  const name =
    detail && detail !== step.stepName
      ? `${step.stepName || step.action} · ${detail}`
      : step.stepName || step.action;
  left.append(
    doc.createTextNode(`${index + 1} `),
    markEl,
    doc.createTextNode(` ${name}`),
  );
  const right = doc.createElement('span');
  right.className = 'step-meta';
  right.textContent = duration;
  row.append(left, right);
  row.title = label;
  if (running) row.dataset.hudCurrent = '1';
  return row;
}

function displayDetail(step: StepRunResult): string {
  const text = step.result.text;
  if (typeof text === 'string' && text.length > 0) {
    return step.result.sensitive === true ? PASSWORD_MASK : text;
  }
  return step.stepName;
}

function cardWidthPx(narrow: boolean, viewWidth: number): number {
  const max = narrow ? HudMetrics.cardWidthCompact : HudMetrics.cardWidthWide;
  const available = viewWidth - HudMetrics.edgeInset * 2;
  return available < max ? Math.max(available, 0) : max;
}

type VisibleViewport = {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
  obscuredBottom: number;
  obscuredRight: number;
};

/** Visible box, including Safari toolbars that shrink `visualViewport`. */
function visibleViewport(view: Window | null | undefined): VisibleViewport {
  const layoutW = view?.innerWidth ?? HudMetrics.cardWidthWide;
  const layoutH = view?.innerHeight ?? 800;
  const vv = view?.visualViewport;
  if (!vv) {
    return {
      width: layoutW,
      height: layoutH,
      offsetTop: 0,
      offsetLeft: 0,
      obscuredBottom: 0,
      obscuredRight: 0,
    };
  }
  return {
    width: vv.width,
    height: vv.height,
    offsetTop: vv.offsetTop,
    offsetLeft: vv.offsetLeft,
    obscuredBottom: Math.max(0, layoutH - vv.offsetTop - vv.height),
    obscuredRight: Math.max(0, layoutW - vv.offsetLeft - vv.width),
  };
}

function applyHostChrome(
  host: HTMLElement,
  visible: boolean,
  origin: { left: number; bottom: number } | undefined,
): void {
  const view = host.ownerDocument.defaultView;
  const narrow =
    typeof view?.matchMedia === 'function'
      ? view.matchMedia(NARROW_QUERY).matches === true
      : false;
  const box = visibleViewport(view);
  const width = cardWidthPx(narrow, box.width);
  const maxHeight = Math.max(
    HudMetrics.barHeight,
    box.height - HudMetrics.edgeInset * 2,
  );
  host.style.setProperty('all', 'initial', 'important');
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('z-index', '2147483646', 'important');
  host.style.setProperty('display', visible ? 'block' : 'none', 'important');
  host.style.setProperty('pointer-events', 'auto', 'important');
  host.style.setProperty('box-sizing', 'border-box', 'important');
  // Flutter: fixed card width (280 compact / 380 wide), bottom-right with
  // `_edgeInset` 8 (+ safe area). Never stretch full bleed on phone.
  host.style.setProperty('width', `${width}px`, 'important');
  host.style.setProperty(
    'max-width',
    `${Math.max(0, box.width - HudMetrics.edgeInset * 2)}px`,
    'important',
  );
  // `dvh` tracks mobile browser chrome; the px cap follows visualViewport.
  host.style.setProperty(
    'max-height',
    `min(${maxHeight}px, calc(100dvh - ${HudMetrics.edgeInset * 2}px))`,
    'important',
  );
  if (origin) {
    host.style.setProperty('top', 'auto', 'important');
    host.style.setProperty('left', `${origin.left}px`, 'important');
    host.style.setProperty('right', 'auto', 'important');
    host.style.setProperty('bottom', `${origin.bottom}px`, 'important');
    return;
  }
  host.style.setProperty('top', 'auto', 'important');
  host.style.setProperty('left', 'auto', 'important');
  host.style.setProperty(
    'right',
    `calc(${HudMetrics.edgeInset + box.obscuredRight}px + env(safe-area-inset-right, 0px))`,
    'important',
  );
  // Flutter Positioned.bottom: the bar stays put and the panel grows up.
  // Add the visual-viewport gap so Safari’s bottom toolbar does not cover it.
  host.style.setProperty(
    'bottom',
    `calc(${HudMetrics.edgeInset + box.obscuredBottom}px + env(safe-area-inset-bottom, 0px))`,
    'important',
  );
}

/** Keep the open steps/tools panel inside the visible viewport and scroll it. */
function clampOpenPanels(host: HTMLElement, shadow: ShadowRoot): void {
  const view = host.ownerDocument.defaultView;
  const box = visibleViewport(view);
  const narrow =
    typeof view?.matchMedia === 'function'
      ? view.matchMedia(NARROW_QUERY).matches === true
      : false;
  const bar = shadow.querySelector('.bar') as HTMLElement | null;
  const barHeight = bar?.getBoundingClientRect().height || HudMetrics.barHeight;
  const reserved = barHeight + HudMetrics.edgeInset * 2 + 6;
  const room = Math.max(0, box.height - reserved);
  const cap = narrow ? 280 : 320;
  const panelMax = Math.min(cap, room);
  host.style.setProperty('--hud-panel-max', `${panelMax}px`);
}

function styleSheet(doc: Document): HTMLStyleElement {
  const style = doc.createElement('style');
  style.textContent = `
    :host { all: initial; }
    [hidden] { display: none !important; }
    .shell {
      box-sizing: border-box;
      width: 100%;
      max-width: 100%;
      max-height: inherit;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 6px;
      font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
      color: ${HudColors.overlayForeground};
    }
    .steps-panel, .tools-panel {
      box-sizing: border-box;
      border-radius: ${HudMetrics.radius}px;
      border: 1px solid ${HudColors.line};
      box-shadow: 0 2px 8px rgba(26, 26, 26, 0.16);
      overflow: hidden;
      min-height: 0;
      flex: 0 1 auto;
    }
    .steps-panel {
      background: ${HudColors.stepsSurface};
      color: ${HudColors.stepsInk};
      max-height: var(--hud-panel-max, 280px);
      overflow: auto;
      -webkit-overflow-scrolling: touch;
    }
    .tools-panel {
      background: ${OVERLAY_BG};
      padding: 8px 8px 10px;
      max-height: var(--hud-panel-max, 280px);
      overflow: auto;
      -webkit-overflow-scrolling: touch;
    }
    .tools-mode {
      display: flex; align-items: center; gap: 10px; width: 100%;
      padding: 8px; border: 0; border-radius: ${HudMetrics.radiusCompact}px;
      background: transparent; color: inherit; font: inherit; text-align: left;
      cursor: pointer;
    }
    .tools-mode.active { background: rgba(37, 99, 235, 0.18); }
    .tools-mode .tools-icon,
    .tools-pref .tools-icon,
    .tools-mode .tools-check {
      display: grid; place-content: center; width: 16px; height: 16px;
      flex: 0 0 auto;
    }
    .tools-mode .tools-icon svg,
    .tools-pref .tools-icon svg,
    .tools-mode .tools-check svg { width: 16px; height: 16px; display: block; }
    .tools-mode.active .tools-icon,
    .tools-mode .tools-check { color: ${HudColors.highlight}; }
    .tools-mode .tools-label { flex: 1; min-width: 0; font-weight: 600; }
    .tools-divider {
      height: 1px; margin: 6px 0; background: rgba(255,255,255,0.16); border: 0;
    }
    .tools-pref {
      display: flex; align-items: center; gap: 10px; min-height: 36px;
      padding: 0 8px;
    }
    .tools-pref.muted { opacity: 0.55; }
    .tools-pref .tools-label { flex: 1; min-width: 0; font-weight: 600; }
    .tools-seg {
      display: inline-flex; border-radius: ${HudMetrics.radiusCompact}px;
      border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.08);
      overflow: hidden;
    }
    .tools-seg.disabled { opacity: 0.55; }
    .tools-seg button {
      min-width: 56px; height: 28px; border: 0; background: transparent;
      color: inherit; font: 600 11px/1 ui-sans-serif, system-ui, sans-serif;
      cursor: pointer; padding: 0 8px;
    }
    .tools-seg button.selected,
    .tools-seg button[aria-pressed="true"] {
      background: ${HudColors.highlight}; color: #fff;
    }
    .tools-seg button:disabled { cursor: default; }
    .bar {
      position: relative;
      z-index: 3;
      flex: 0 0 auto;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      border-radius: ${HudMetrics.radius}px;
      border: 1px solid ${HudColors.line};
      background: ${OVERLAY_BG};
      box-shadow: 0 2px 8px rgba(26, 26, 26, 0.16);
      overflow: visible;
    }
    .bar-row {
      display: flex;
      align-items: center;
      min-height: ${HudMetrics.barHeight}px;
      height: ${HudMetrics.barHeight}px;
    }
    .grip {
      width: ${HudMetrics.railWidth}px;
      align-self: stretch;
      display: grid;
      place-content: center;
      gap: 3px;
      cursor: grab;
      border-right: 1px solid rgba(255,255,255,0.28);
      touch-action: none;
    }
    .grip span {
      width: 3px; height: 3px; border-radius: 50%;
      background: rgba(255,255,255,0.75);
      box-shadow: 5px 0 0 rgba(255,255,255,0.75);
    }
    .status-hit {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 4px 0 6px;
      cursor: pointer;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
    }
    .status-icon {
      display: grid;
      place-content: center;
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      opacity: 0.95;
    }
    .status-icon svg { width: 14px; height: 14px; display: block; }
    .badge {
      font: 600 10px/1.2 ui-sans-serif, system-ui, sans-serif;
      padding: 2px 6px;
      border-radius: ${HudMetrics.radius}px;
      background: rgba(255,255,255,0.16);
      white-space: nowrap;
      flex: 0 0 auto;
    }
    .live-line {
      min-width: 0;
      flex: 1;
      margin: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
    }
    .flow { font-weight: 600; }
    .progress-text, .detail {
      color: rgba(255,255,255,0.78);
      font-weight: 400;
    }
    .meta, [data-hud-action], [data-hud-status] {
      margin: 0;
      color: rgba(255,255,255,0.78);
    }
    .sr-only {
      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0,0,0,0); border: 0;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0;
      padding-right: 4px;
      flex: 0 0 auto;
    }
    .icon-btn {
      box-sizing: border-box;
      width: ${HudMetrics.hitSize}px;
      height: ${HudMetrics.hitSize}px;
      min-width: ${HudMetrics.hitSize}px;
      min-height: ${HudMetrics.hitSize}px;
      padding: 0;
      margin: 0;
      border: 0;
      border-radius: ${HudMetrics.radiusCompact}px;
      background: transparent;
      color: ${HudColors.overlayForeground};
      display: grid;
      place-content: center;
      font: 600 12px/1 ui-sans-serif, system-ui, sans-serif;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
    }
    .icon-btn svg { width: ${HudMetrics.iconSize}px; height: ${HudMetrics.iconSize}px; display: block; }
    .chevron-btn {
      width: 20px;
      min-width: 20px;
      height: 28px;
      min-height: 28px;
      flex: 0 0 auto;
      color: rgba(255,255,255,0.85);
    }
    .icon-btn.active {
      background: rgba(37, 99, 235, 0.22);
      color: ${HudColors.highlight};
    }
    .icon-btn:focus-visible {
      outline: 2px solid ${HudColors.highlight};
      outline-offset: 2px;
    }
    .icon-btn:disabled { opacity: 0.45; cursor: default; }
    .more-wrap { position: relative; }
    .more-menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 6px);
      z-index: 4;
      min-width: 196px;
      padding: 6px 0;
      border-radius: 8px;
      background: #1f2937;
      box-shadow: 0 8px 24px rgba(0,0,0,0.28);
      z-index: 2;
    }
    .more-menu button {
      display: block;
      width: 100%;
      border: 0;
      background: transparent;
      color: #f8fafc;
      text-align: left;
      padding: 8px 14px;
      font: 500 13px/1.3 ui-sans-serif, system-ui, sans-serif;
      cursor: pointer;
    }
    .icon-btn.text-btn {
      width: auto;
      min-width: ${HudMetrics.hitSize}px;
      padding: 0 10px;
      font-size: 12px;
    }
    .live-caption {
      padding: 6px 12px 7px;
      border-top: 1px solid rgba(255,255,255,0.12);
      font-weight: 600;
      color: rgba(255,255,255,0.88);
    }
    .progress-track {
      height: ${HudMetrics.progressHeight}px;
      background: rgba(255,255,255,0.2);
    }
    .progress {
      height: 100%;
      width: 0%;
      background: ${HudColors.highlight};
    }
    ol {
      margin: 0;
      padding: 8px 10px;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 0;
      color: ${HudColors.stepsInk};
      font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
    }
    li[data-hud-current="1"] { font-weight: 600; }
    li[data-hud-outcome="success"] .step-mark,
    li[data-hud-outcome="flaky"] .step-mark {
      color: ${HudColors.green};
    }
    li[data-hud-outcome="failed"], li[data-hud-outcome="blocked"] {
      color: ${HudColors.warm};
    }
    li[data-hud-outcome="pending"] {
      color: ${HudColors.stepsMuted};
    }
    .step-mark { display: inline-block; min-width: 1.1em; }
    .step-meta { color: ${HudColors.stepsMuted}; white-space: nowrap; }
    .recorder {
      margin-top: 0;
      background: ${OVERLAY_BG};
      border-radius: ${HudMetrics.radius}px;
      border: 1px solid ${HudColors.line};
      padding: 8px;
    }
    .recorder .controls { display: flex; flex-wrap: wrap; gap: 6px; }
    .recorder button {
      font: inherit;
      color: ${HudColors.overlaySurface};
      background: ${HudColors.overlayForeground};
      border: 0;
      border-radius: ${HudMetrics.radiusCompact}px;
      padding: 8px 12px;
      min-height: 44px;
      cursor: pointer;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      margin-top: 8px;
      font: 11px/1.35 ui-monospace, monospace;
      color: ${HudColors.stepsInk};
      background: ${HudColors.stepsSurface};
      border: 0;
      border-radius: ${HudMetrics.radiusCompact}px;
      padding: 6px;
      resize: vertical;
    }
    .highlight {
      position: fixed;
      pointer-events: none;
      box-sizing: border-box;
      border: 2px solid ${HudColors.highlight};
      border-radius: ${HudMetrics.radiusCompact}px;
      background: rgba(37, 99, 235, 0.08);
      box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.92);
      opacity: 1;
      transition: opacity 0.14s linear;
    }
    .highlight.fade { opacity: 0; }
    .highlight.tap-cue {
      box-shadow:
        0 0 0 2.5px rgba(255, 255, 255, 0.92),
        0 0 0 10px rgba(37, 99, 235, 0.35);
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
    <div class="shell" role="region" aria-label="Fanny run">
      <div class="steps-panel" data-hud-steps-panel>
        <ol data-hud-results></ol>
      </div>
      <div class="tools-panel" data-hud-tools-panel hidden>
        <button type="button" class="tools-mode" data-hud-inspect-toggle aria-pressed="false">
          <span class="tools-icon" data-tools-icon></span>
          <span class="tools-label" data-tools-label>Inspect finders</span>
          <span class="tools-check" data-tools-check hidden></span>
        </button>
        <button type="button" class="tools-mode" data-hud-a11y-toggle aria-pressed="false">
          <span class="tools-icon" data-tools-icon></span>
          <span class="tools-label" data-tools-label>Accessibility X-Ray</span>
          <span class="tools-check" data-tools-check hidden></span>
        </button>
        <hr class="tools-divider" />
        <div class="tools-pref" data-tools-pace-row${paceControl ? '' : ' hidden'}>
          <span class="tools-icon" data-hud-pace-icon></span>
          <span class="tools-label">Pace</span>
          <div class="tools-seg" data-hud-pace role="group" aria-label="Pace">
            <button type="button" data-pace="follow">Follow</button>
            <button type="button" data-pace="fast">Fast</button>
            <button type="button" data-pace="demo">Demo</button>
          </div>
        </div>
        <div class="tools-pref" data-tools-ghost-row>
          <span class="tools-icon" data-hud-ghost-icon></span>
          <span class="tools-label" data-tools-ghost-label>Ghost finger</span>
          <div class="tools-seg" data-hud-ghost role="group" aria-label="Ghost finger">
            <button type="button" data-ghost="off">Off</button>
            <button type="button" data-ghost="on">On</button>
          </div>
        </div>
      </div>
      <div class="bar">
        <div class="bar-row">
          <div class="grip" data-hud-grip title="Drag" aria-label="Drag">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
          <button type="button" class="status-hit" data-hud-status-hit aria-label="Toggle list">
            <span class="status-icon" data-hud-status-icon></span>
            <span class="badge" data-hud-badge hidden></span>
            <span class="live-line">
              <span class="flow" data-hud-flow></span><span class="progress-text" data-hud-progress-text></span><span class="detail" data-hud-detail></span>
            </span>
            <span class="sr-only" data-hud-action></span>
            <span class="sr-only" data-hud-status></span>
            <span class="icon-btn chevron-btn" data-hud-chevron aria-hidden="true"></span>
          </button>
          <div class="actions">
            <button type="button" class="icon-btn" data-hud-tools aria-label="Tools" title="Tools"></button>
            <button type="button" class="icon-btn" data-hud-pause aria-label="Pause" title="Pause"></button>
            <button type="button" class="icon-btn" data-hud-stop aria-label="Stop" title="Stop"></button>
            <button type="button" class="icon-btn" data-hud-retry hidden aria-label="Retry step" title="Retry step"></button>
            <button type="button" class="icon-btn" data-hud-view hidden aria-label="View results" title="View results"></button>
            <button type="button" class="icon-btn" data-hud-rerun hidden aria-label="Rerun flow from Home" title="Rerun flow from Home"></button>
            <div class="more-wrap">
              <button type="button" class="icon-btn" data-hud-more hidden aria-label="More actions" title="More actions"></button>
              <div class="more-menu" data-hud-more-menu hidden>
                <button type="button" data-hud-continue>Continue</button>
                <button type="button" data-hud-rerun-menu>Rerun flow from Home</button>
                <button type="button" data-hud-copy-failure>Copy failure report</button>
                <button type="button" data-hud-more-close>Close</button>
              </div>
            </div>
            <button type="button" class="icon-btn text-btn" data-hud-details hidden>Details</button>
            <button type="button" class="icon-btn" data-hud-close hidden aria-label="Close" title="Close"></button>
          </div>
        </div>
        <div class="live-caption" data-hud-live-caption hidden></div>
        <div class="progress-track" data-hud-progress-track hidden>
          <div class="progress" data-hud-progress></div>
        </div>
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
    </div>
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
    detail: shadow.querySelector('[data-hud-detail]') as HTMLElement,
    progressText: shadow.querySelector(
      '[data-hud-progress-text]',
    ) as HTMLElement,
    badge: shadow.querySelector('[data-hud-badge]') as HTMLElement,
    statusIcon: shadow.querySelector('[data-hud-status-icon]') as HTMLElement,
    statusHit: shadow.querySelector(
      '[data-hud-status-hit]',
    ) as HTMLButtonElement,
    results: shadow.querySelector('[data-hud-results]') as HTMLOListElement,
    stepsPanel: shadow.querySelector('[data-hud-steps-panel]') as HTMLElement,
    toolsPanel: shadow.querySelector('[data-hud-tools-panel]') as HTMLElement,
    inspectToggle: shadow.querySelector(
      '[data-hud-inspect-toggle]',
    ) as HTMLButtonElement | null,
    a11yToggle: shadow.querySelector(
      '[data-hud-a11y-toggle]',
    ) as HTMLButtonElement | null,
    paceIcon: shadow.querySelector(
      '[data-hud-pace-icon]',
    ) as HTMLElement | null,
    ghostIcon: shadow.querySelector(
      '[data-hud-ghost-icon]',
    ) as HTMLElement | null,
    ghost: shadow.querySelector('[data-hud-ghost]') as HTMLElement | null,
    liveCaption: shadow.querySelector('[data-hud-live-caption]') as HTMLElement,
    progress: shadow.querySelector('[data-hud-progress]') as HTMLElement,
    progressTrack: shadow.querySelector(
      '[data-hud-progress-track]',
    ) as HTMLElement,
    grip: shadow.querySelector('[data-hud-grip]') as HTMLElement,
    chevron: shadow.querySelector('[data-hud-chevron]') as HTMLElement,
    tools: shadow.querySelector('[data-hud-tools]') as HTMLButtonElement,
    pace: shadow.querySelector('[data-hud-pace]') as HTMLElement | null,
    pause: shadow.querySelector('[data-hud-pause]') as HTMLButtonElement,
    stop: shadow.querySelector('[data-hud-stop]') as HTMLButtonElement,
    details: shadow.querySelector(
      '[data-hud-details]',
    ) as HTMLButtonElement | null,
    close: shadow.querySelector('[data-hud-close]') as HTMLButtonElement,
    retry: shadow.querySelector('[data-hud-retry]') as HTMLButtonElement,
    view: shadow.querySelector('[data-hud-view]') as HTMLButtonElement,
    rerun: shadow.querySelector('[data-hud-rerun]') as HTMLButtonElement,
    more: shadow.querySelector('[data-hud-more]') as HTMLButtonElement,
    moreMenu: shadow.querySelector('[data-hud-more-menu]') as HTMLElement,
    continueFrom: shadow.querySelector(
      '[data-hud-continue]',
    ) as HTMLButtonElement,
    rerunMenu: shadow.querySelector(
      '[data-hud-rerun-menu]',
    ) as HTMLButtonElement,
    copyFailure: shadow.querySelector(
      '[data-hud-copy-failure]',
    ) as HTMLButtonElement,
    moreClose: shadow.querySelector(
      '[data-hud-more-close]',
    ) as HTMLButtonElement,
    highlight: shadow.querySelector('[data-hud-highlight]') as HTMLElement,
    recorder: shadow.querySelector('[data-hud-recorder]') as HTMLElement,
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
