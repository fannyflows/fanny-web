import { findElements } from '../dom/find.js';
import { PASSWORD_MASK } from '../dom/visible.js';
import type {
  FlowEndEvent,
  RunnerHooks,
  StepEndEvent,
  StepStartEvent,
  StepRunResult,
} from '../runner/types.js';
import type { FannyStep } from '../types.js';
import { createHudRecorder, type HudRecorder } from './recorder.js';

const HOST_ATTR = 'data-fanny-hud';

export type CreateHudOptions = {
  /** Feature flag. When false, the HUD is not mounted. */
  enabled: boolean;
  document?: Document;
  /** Show Record controls and capture clicks and typing as Format 1.0 steps. */
  recorder?: boolean;
};

export type FannyHud = {
  readonly enabled: boolean;
  readonly hooks: RunnerHooks;
  run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T>;
  pause(): void;
  resume(): void;
  step(): void;
  stop(): void;
  destroy(): void;
  /** Present when `recorder` is true. */
  recorder?: HudRecorder;
};

type GateWaiter = {
  resolve: () => void;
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
  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.hidden = !options.recorder;
  applyHostChrome(host, Boolean(options.recorder));

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.append(styleSheet(doc), panel(doc, Boolean(options.recorder)));
  doc.body.append(host);

  const ui = bindUi(shadow);
  let paused = false;
  let stepOnce = false;
  let running = false;
  let controller: AbortController | undefined;
  let waiter: GateWaiter | undefined;
  let highlightTarget: Element | undefined;
  let results: StepRunResult[] = [];

  const render = (): void => {
    ui.flow.textContent = ui.flow.dataset.name || '—';
    ui.action.textContent = ui.action.dataset.value || '—';
    ui.status.textContent = statusLabel();
    ui.results.replaceChildren(...results.map((step) => resultRow(doc, step)));
    ui.pause.disabled = !running;
    ui.pause.textContent = paused ? 'Resume' : 'Pause';
    ui.step.disabled = !running;
    ui.stop.disabled = !running;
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
      ui.flow.dataset.name = event.flow.name;
      ui.action.dataset.value = event.step.action;
      ui.status.dataset.live = 'running';
      highlightTarget = findTarget(event.step, doc);
      running = true;
      host.hidden = false;
      applyHostChrome(host, true);
      render();
      if (controller) await waitIfPaused(controller.signal);
      render();
    },
    async onStepEnd(event: StepEndEvent) {
      results = [...results, event.result];
      highlightTarget = undefined;
      ui.status.dataset.live = event.result.outcome;
      render();
    },
    async onFlowEnd(event: FlowEndEvent) {
      running = false;
      paused = false;
      stepOnce = false;
      highlightTarget = undefined;
      ui.status.dataset.final = event.result.status;
      results = event.result.steps;
      render();
      release();
    },
  };

  ui.pause.addEventListener('click', () => {
    if (paused) hud.resume();
    else hud.pause();
  });
  ui.step.addEventListener('click', () => hud.step());
  ui.stop.addEventListener('click', () => hud.stop());
  ui.record?.addEventListener('click', () => {
    if (!recorder) return;
    if (recorder.recording) recorder.stop();
    else recorder.start();
    host.hidden = false;
    applyHostChrome(host, true);
    render();
  });
  ui.copy?.addEventListener('click', () => {
    if (!recorder) return;
    void doc.defaultView?.navigator.clipboard?.writeText(
      recorder.catalogJson(),
    );
  });
  ui.download?.addEventListener('click', () => {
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
  ui.accept?.addEventListener('click', () => {
    recorder?.acceptSuggestions();
    render();
  });
  const refreshRecorder = () => {
    if (recorder?.recording) render();
  };
  doc.addEventListener('click', refreshRecorder, true);
  doc.addEventListener('input', refreshRecorder, true);

  const onViewport = () => placeHighlight();
  doc.defaultView?.addEventListener('scroll', onViewport, true);
  doc.defaultView?.addEventListener('resize', onViewport);

  const hud: FannyHud = {
    enabled: true,
    hooks,
    async run(work) {
      controller = new AbortController();
      results = [];
      running = true;
      host.hidden = false;
      applyHostChrome(host, true);
      ui.status.dataset.final = '';
      ui.status.dataset.live = paused ? 'paused' : 'running';
      render();
      try {
        return await work(controller.signal);
      } finally {
        running = false;
        highlightTarget = undefined;
        controller = undefined;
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
      controller?.abort();
      release();
    },
    recorder,
    destroy() {
      hud.stop();
      recorder?.destroy();
      doc.removeEventListener('click', refreshRecorder, true);
      doc.removeEventListener('input', refreshRecorder, true);
      doc.defaultView?.removeEventListener('scroll', onViewport, true);
      doc.defaultView?.removeEventListener('resize', onViewport);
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
    run(work) {
      return work(new AbortController().signal);
    },
    pause() {},
    resume() {},
    step() {},
    stop() {},
    destroy() {},
  };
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
  host.style.setProperty('all', 'initial', 'important');
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('right', '16px', 'important');
  host.style.setProperty('bottom', '16px', 'important');
  host.style.setProperty('z-index', '2147483646', 'important');
  host.style.setProperty('display', visible ? 'block' : 'none', 'important');
}

function styleSheet(doc: Document): HTMLStyleElement {
  const style = doc.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .panel {
      box-sizing: border-box;
      width: 280px;
      padding: 12px;
      border: 1px solid #2c333a;
      border-radius: 10px;
      background: #1b1f24;
      color: #f4f1ea;
      font: 12px/1.4 ui-sans-serif, system-ui, sans-serif;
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
    li { padding: 2px 0; color: #e6edf2; }
    .controls { display: flex; gap: 6px; }
    button {
      font: inherit;
      color: #1b1f24;
      background: #f4f1ea;
      border: 1px solid #f4f1ea;
      border-radius: 6px;
      padding: 4px 8px;
      cursor: pointer;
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
    }
  `;
  return style;
}

function panel(doc: Document, recorder: boolean): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
    <div class="highlight" data-hud-highlight hidden></div>
    <section class="panel" role="region" aria-label="Fanny run">
      <p class="flow" data-hud-flow></p>
      <p class="meta"><span data-hud-action></span> · <span data-hud-status></span></p>
      <ol data-hud-results></ol>
      <div class="controls">
        <button type="button" data-hud-pause>Pause</button>
        <button type="button" data-hud-step>Step</button>
        <button type="button" data-hud-stop>Stop</button>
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
    pause: shadow.querySelector('[data-hud-pause]') as HTMLButtonElement,
    step: shadow.querySelector('[data-hud-step]') as HTMLButtonElement,
    stop: shadow.querySelector('[data-hud-stop]') as HTMLButtonElement,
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
