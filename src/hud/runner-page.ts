/**
 * Fanny flow-list page. Shadow DOM, mounted only when `enabled` is true.
 * Mirrors Flutter `FlowRunnerPage` and `FlowListPanel`: Fanny's own light
 * and dark palette, master–detail from 700px, search, Record, filters,
 * grouped rows, and Run All.
 */

import { cucumberBatchFileName, toCucumberReport } from '../cucumber-report.js';
import type { FlowRunResult } from '../runner/types.js';

export type FlowRunnerStep = {
  name: string;
  group?: string;
};

export type FlowRunnerListItem = {
  id: string;
  name: string;
  description: string;
  domain: string;
  layer: 'ui' | 'mw';
  mutates?: boolean;
  excludeFromRunAll?: boolean;
  hidden?: boolean;
  host?: boolean;
  steps?: FlowRunnerStep[];
};

export type CreateFlowRunnerPageOptions = {
  enabled: boolean;
  document?: Document;
  flows: () => FlowRunnerListItem[];
  hostLabel?: string;
  onRun: (ids: string[]) => void | Promise<void>;
  onRecord?: () => void;
};

export type FlowRunnerOutcome = 'passed' | 'failed' | 'blocked' | 'stopped';

export type FlowRunnerRunResult = {
  id: string;
  name: string;
  outcome: FlowRunnerOutcome;
  stepTotal: number;
  failedStepName?: string;
  message?: string;
  durationMs?: number;
};

export type FlowRunnerSummary = {
  results: FlowRunnerRunResult[];
  elapsedMs: number;
  stoppedAfter?: number;
  total: number;
  /** Full runs, used to write the Cucumber file the summary can download. */
  runs?: FlowRunResult[];
};

export type FlowRunnerPage = {
  readonly enabled: boolean;
  open(): void;
  close(): void;
  /** Remember the last result so Passed / Failed filters and row state update. */
  recordResults(results: FlowRunnerRunResult[]): void;
  /** Flutter Run All summary dialog, shown after a batch returns to the list. */
  showRunAllSummary(summary: FlowRunnerSummary): void;
  /** Open one flow's detail, matching Flutter View results. */
  showFlow(id: string): void;
  destroy(): void;
};

const HOST_ATTR = 'data-fanny-runner';
const NARROW = 700;
const COMPACT_BACK = 480;
const WIDE_FILTERS = 520;

const CSS = `
:host {
  position: fixed;
  inset: 0;
  z-index: 40;
  --ink: #1a1a1a;
  --paper: #ffffff;
  --blue: #334155;
  --warm: #b91c1c;
  --green: #15803d;
  --success-soft: #eaf5ee;
  --danger-soft: #fbeaea;
  --warning-soft: #f8f1e7;
  --line: #e5e5e5;
  --muted: #737373;
  --muted-strong: #525252;
  --inset: #f5f5f5;
  --warning: #737373;
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :host {
    --ink: #f5f5f5;
    --paper: #171717;
    --blue: #e5e5e5;
    --warm: #f87171;
    --green: #4ade80;
    --success-soft: #14301f;
    --danger-soft: #3a1717;
    --warning-soft: #3a2e1a;
    --line: #333333;
    --muted: #a3a3a3;
    --muted-strong: #d4d4d4;
    --inset: #262626;
    --warning: #a3a3a3;
    color-scheme: dark;
  }
}
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
.page {
  position: absolute; inset: 0;
  display: flex;
  background: var(--paper);
  color: var(--ink);
  font: 13px/1.35 Roboto, system-ui, sans-serif;
}
.list-pane {
  display: flex; flex-direction: column;
  min-width: 0; min-height: 0; flex: 1;
  background: var(--paper);
}
.page.wide .list-pane { flex: 0 0 360px; width: 360px; }
.detail-pane {
  display: none; flex: 1; min-width: 0; min-height: 0;
  border-left: 1px solid var(--line);
  background: var(--paper);
}
.page.wide .detail-pane { display: flex; flex-direction: column; }
.page.narrow-detail .list-pane { display: none; }
.page.narrow-detail .detail-pane { display: flex; flex-direction: column; border-left: 0; }
header.list-head {
  display: flex; align-items: center;
  padding: 4px 8px 4px 4px;
  min-height: 48px;
  background: var(--paper);
}
header.list-head .title {
  font-size: 16px; font-weight: 600; line-height: 1.3;
  margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.spacer { flex: 1; }
button, input { font: inherit; color: inherit; }
button {
  border: 0; background: transparent; color: inherit; cursor: pointer;
  border-radius: 4px; padding: 0;
}
button:disabled { opacity: 0.45; cursor: not-allowed; }
.icon-btn {
  width: 40px; height: 40px; display: inline-grid; place-items: center;
  color: var(--ink); flex: none;
}
.icon-btn svg { display: block; }
.back-icon { color: var(--blue); }
.record {
  display: inline-flex; align-items: center; gap: 4px;
  color: var(--warm); font-size: 12px; font-weight: 600; line-height: 1.3;
  min-height: 40px; padding: 0 6px;
}
.record .dot {
  width: 12px; height: 12px; border-radius: 50%; background: currentColor;
}
.menu { position: relative; }
.menu-pop {
  position: absolute; right: 0; top: 40px; z-index: 2;
  min-width: 180px; padding: 6px 0;
  background: var(--paper); border: 1px solid var(--line); border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0,0,0,.12);
}
.menu-pop button {
  display: block; width: 100%; text-align: left;
  padding: 10px 14px; font-size: 13px; border-radius: 0;
}
.menu-pop button:disabled { opacity: 0.45; }
.search-head { display: flex; align-items: center; width: 100%; }
.search-head input {
  flex: 1; border: 0; outline: none; background: transparent;
  color: var(--ink); font-size: 13px; padding: 10px 0;
}
.search-head input::placeholder { color: var(--muted); }
.rule { height: 1px; background: var(--line); border: 0; margin: 0; }
.filters { padding: 10px 12px 8px; display: flex; flex-direction: column; gap: 8px; }
.filter-row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.domains, .outcomes {
  display: flex; gap: 8px; overflow-x: auto; min-width: 0;
  scrollbar-width: none;
}
.domains::-webkit-scrollbar, .outcomes::-webkit-scrollbar { display: none; }
.filter-row .domains { flex: 1; }
.filter-row .layers { flex: 1; }
.chip {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 40px; padding: 8px 12px;
  border: 1px solid var(--line); border-radius: 20px;
  background: var(--paper); color: var(--ink);
  font-size: 12px; font-weight: 600; white-space: nowrap;
}
.chip .count {
  padding: 1px 6px; border-radius: 20px; background: var(--inset);
  color: var(--muted-strong); font-weight: 400;
  font-variant-numeric: tabular-nums;
}
.chip.active {
  border-color: var(--blue);
  background: color-mix(in srgb, var(--blue) 8%, var(--paper));
  color: var(--blue);
}
.chip.active .count {
  background: color-mix(in srgb, var(--blue) 12%, var(--paper));
  color: var(--blue);
}
.layers {
  display: flex; gap: 0; height: 36px; padding: 3px;
  background: var(--inset); border: 1px solid var(--line); border-radius: 6px;
}
.layer {
  flex: 1; min-width: 0; height: 30px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 4px; color: var(--muted-strong);
  font-size: 12px; font-weight: 600; white-space: nowrap;
}
.layer .n { font-weight: 400; color: var(--muted); margin-left: 4px; }
.layer.active {
  background: var(--paper); color: var(--ink);
  box-shadow: inset 0 0 0 1px var(--line);
}
.layer.active .n { color: var(--ink); }
@media (prefers-color-scheme: dark) {
  .layer.active { background: color-mix(in srgb, var(--inset) 86%, var(--ink)); }
}
.outcome {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 32px; padding: 6px 10px;
  border: 1px solid var(--line); border-radius: 20px;
  background: var(--paper); color: var(--muted-strong);
  font-size: 12px; font-weight: 600; white-space: nowrap;
}
.outcome .dot { width: 7px; height: 7px; border-radius: 50%; }
.outcome .n { font-weight: 400; font-variant-numeric: tabular-nums; }
.outcome.active { border-width: 1.5px; color: var(--ink); background: color-mix(in srgb, var(--tone) 12%, var(--paper)); }
.outcome:disabled { opacity: 0.55; }
.list { overflow: auto; flex: 1; min-height: 0; }
.group {
  padding: 10px 14px 0;
}
.group .label {
  display: flex; gap: 6px; align-items: baseline;
  font-size: 11px; font-weight: 600; letter-spacing: 0.6px;
  color: var(--muted-strong); line-height: 1.3;
}
.group .gcount { font-weight: 400; letter-spacing: 0; color: var(--muted); font-variant-numeric: tabular-nums; }
.group hr { border: 0; border-top: 1px solid var(--line); margin: 6px 0 0; }
.row {
  width: 100%; display: flex; align-items: center; gap: 2px;
  text-align: left; padding: 2px 6px 2px 4px; min-height: 52px;
  background: transparent; color: inherit; border-radius: 0;
  border-left: 2px solid transparent;
}
.row.selected {
  background: color-mix(in srgb, var(--blue) 6%, transparent);
  border-left-color: var(--blue);
}
.row input[type="checkbox"] {
  appearance: none; -webkit-appearance: none;
  width: 18px; height: 18px; margin: 10px 8px; flex: none;
  border: 2px solid var(--muted-strong); border-radius: 2px;
  background: var(--paper); display: grid; place-items: center;
}
.row input[type="checkbox"]:checked {
  background: var(--blue); border-color: var(--blue);
}
.row input[type="checkbox"]:checked::after {
  content: ""; width: 9px; height: 5px;
  border-left: 2px solid var(--paper); border-bottom: 2px solid var(--paper);
  transform: rotate(-45deg) translate(0, -1px);
}
.copy {
  flex: 1; min-width: 0; padding: 6px 0; text-align: left;
  display: flex; flex-direction: column; align-items: flex-start;
}
.copy strong {
  display: block; width: 100%; text-align: left;
  font-size: 13px; font-weight: 500; line-height: 1.35;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.row.selected .copy strong { font-weight: 600; }
.meta { display: flex; align-items: center; justify-content: flex-start; gap: 6px; margin-top: 1px; min-width: 0; width: 100%; }
.steps { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; flex: none; }
.tag {
  padding: 1px 6px; border-radius: 20px;
  font-size: 10px; font-weight: 600; line-height: 1.3;
  background: var(--inset); color: var(--muted-strong);
}
.tag.manual { background: var(--paper); border: 1px solid var(--line); }
.tag.write { background: var(--warning-soft); border: 1px solid color-mix(in srgb, var(--warning) 45%, transparent); }
.tag.host { background: var(--paper); border: 1px solid var(--line); }
.trail { display: flex; align-items: center; gap: 2px; flex: none; color: var(--muted); margin-left: 4px; }
.status {
  width: 28px; height: 28px; border-radius: 50%;
  display: grid; place-items: center;
  background: var(--inset); color: var(--muted);
}
.chev { opacity: 0.7; display: grid; place-items: center; }
.empty {
  flex: 1; display: grid; place-items: center; padding: 24px;
  color: var(--muted); font-size: 12px; text-align: center;
}
.empty button { color: var(--blue); font-size: 13px; padding: 8px; margin-top: 12px; }
footer.dock {
  padding: 8px 12px calc(10px + env(safe-area-inset-bottom));
  background: var(--paper);
}
.dock-row { display: flex; gap: 8px; align-items: center; }
.run {
  flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 40px; padding: 0 16px;
  background: var(--blue); color: var(--paper);
  font-size: 14px; font-weight: 500; border-radius: 4px;
}
.run:disabled { background: var(--line); color: var(--paper); opacity: 1; }
.more {
  width: 44px; height: 40px; display: grid; place-items: center;
  border: 1px solid var(--line); border-radius: 4px; background: var(--paper);
}
.caption {
  margin: 6px 0 0; color: var(--muted); font-size: 12px; line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.detail-empty {
  flex: 1; display: grid; place-items: center; padding: 32px;
  color: var(--muted); font-size: 12px; text-align: center;
}
.detail { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.detail-head {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 12px 8px 8px;
}
.detail-copy { flex: 1; min-width: 0; }
.detail-copy strong {
  display: block; font-size: 16px; font-weight: 600; line-height: 1.3;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.detail-copy span {
  display: block; margin-top: 2px; color: var(--muted); font-size: 12px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.detail-run {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 40px; padding: 0 16px;
  background: var(--blue); color: var(--paper);
  border-radius: 4px; font-size: 14px; font-weight: 500;
}
.steps-list { overflow: auto; flex: 1; padding: 4px 0; }
.step {
  display: flex; align-items: center; gap: 10px;
  height: 40px; padding: 0 12px;
}
.step .idx { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; width: 1.5em; }
.step .pip { width: 8px; height: 8px; border-radius: 50%; background: var(--line); flex: none; }
.step .name { font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.step .group-name { color: var(--muted); font-weight: 400; }
.detail-foot {
  padding: 10px 12px; color: var(--muted); font-size: 12px;
}
.row-outcome { margin-left: auto; font-size: 11px; font-weight: 600; }
.row-outcome.passed { color: var(--green); }
.row-outcome.failed { color: var(--warm); }
.summary-backdrop {
  position: absolute; inset: 0; background: rgb(0 0 0 / 0.4);
  display: grid; place-items: center; padding: 24px; z-index: 2;
}
.summary {
  width: min(560px, 100%); background: var(--paper); color: var(--ink);
  border: 1px solid var(--line); border-radius: 8px; padding: 20px;
  max-height: min(80vh, 640px); overflow: auto;
}
.summary h2 { margin: 0 0 8px; font-size: 18px; }
.summary p { margin: 0 0 12px; color: var(--muted-strong); }
.summary li { margin: 0 0 6px; }
.summary .export {
  display: flex; justify-content: flex-start; margin-top: 4px;
}
.summary .export button {
  min-height: 36px; padding: 0 4px; border: 0; background: transparent;
  color: var(--blue); cursor: pointer; font: inherit; font-size: 13px;
}
.summary .export button:disabled { opacity: 0.6; cursor: default; }
.summary .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.summary button {
  min-height: 36px; padding: 0 12px; border-radius: 4px; border: 1px solid var(--line);
  background: var(--paper); color: var(--ink); cursor: pointer;
}
.summary button.primary { background: var(--blue); color: var(--paper); border-color: var(--blue); }
.notice {
  position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%);
  background: var(--ink); color: var(--paper); padding: 10px 14px; border-radius: 6px;
  font-size: 13px; z-index: 3;
}
`;

const ICONS = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  search:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  more: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>',
  chevron:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10h12v2H4zm0-4h12v2H4zm0 8h8v2H4zm10 0v6l5-3z"/></svg>',
  playOne:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  remove:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 12h12"/></svg>',
  arrow:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>',
  close:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
  }
  if (seconds > 0) return `${seconds}s`;
  return `${Math.round(ms)} ms`;
}

function disabledPage(): FlowRunnerPage {
  return {
    enabled: false,
    open() {},
    close() {},
    recordResults() {},
    showRunAllSummary() {},
    showFlow() {},
    destroy() {},
  };
}

type Outcome = 'passed' | 'failed' | 'notRun';

export function createFlowRunnerPage(
  options: CreateFlowRunnerPageOptions,
): FlowRunnerPage {
  if (!options.enabled) return disabledPage();

  const doc = options.document ?? document;
  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.hidden = true;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = CSS;
  const page = doc.createElement('div');
  page.className = 'page';
  shadow.append(style, page);
  doc.body.append(host);

  let query = '';
  let searchOpen = false;
  let domain = 'all';
  let layer = 'all';
  let outcome: Outcome | null = null;
  let selectedId: string | null = null;
  const included = new Map<string, boolean>();
  let headerMenu = false;
  let dockMenu = false;
  const outcomes = new Map<string, FlowRunnerOutcome>();
  let summaryHtml = '';
  let summaryReport: string | null = null;
  let summaryExporting = false;
  let noticeTimer: number | undefined;

  const hostLabel = options.hostLabel ?? 'Host';

  const catalog = (): FlowRunnerListItem[] =>
    options.flows().filter((flow) => !flow.hidden);

  const domainLabel = (value: string): string => {
    if (!value) return 'General';
    return value
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((part) => part[0]!.toUpperCase() + part.slice(1))
      .join(' ');
  };

  const matchesSearch = (flow: FlowRunnerListItem): boolean => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const tags = [
      flow.layer === 'ui' ? 'UI' : 'Network',
      flow.mutates ? 'Write' : '',
      flow.excludeFromRunAll ? 'Manual' : '',
      flow.host ? hostLabel : '',
    ];
    return (
      flow.name.toLowerCase().includes(q) ||
      flow.id.toLowerCase().includes(q) ||
      flow.domain.toLowerCase().includes(q) ||
      flow.description.toLowerCase().includes(q) ||
      tags.some((tag) => tag.toLowerCase().includes(q))
    );
  };

  const filtersNarrowed = (): boolean =>
    query.trim() !== '' ||
    domain !== 'all' ||
    layer !== 'all' ||
    outcome !== null;

  const defaultIncluded = (flow: FlowRunnerListItem): boolean =>
    filtersNarrowed() || !flow.excludeFromRunAll;

  const isIncluded = (flow: FlowRunnerListItem): boolean =>
    included.get(flow.id) ?? defaultIncluded(flow);

  const pool = (opts: {
    ignoreDomain?: boolean;
    ignoreLayer?: boolean;
    ignoreOutcome?: boolean;
  }): FlowRunnerListItem[] =>
    catalog().filter((flow) => {
      if (!matchesSearch(flow)) return false;
      if (!opts.ignoreDomain && domain !== 'all' && flow.domain !== domain) {
        return false;
      }
      if (!opts.ignoreLayer && layer !== 'all' && flow.layer !== layer) {
        return false;
      }
      if (!opts.ignoreOutcome && outcome) {
        const recorded = outcomes.get(flow.id);
        if (outcome === 'notRun') return recorded == null;
        if (outcome === 'passed') return recorded === 'passed';
        if (outcome === 'failed') return recorded === 'failed';
      }
      return true;
    });

  const domainFlows = (): FlowRunnerListItem[] => pool({ ignoreOutcome: true });

  const filtered = (): FlowRunnerListItem[] => pool({});

  const pageWidth = (): number =>
    host.clientWidth || doc.defaultView?.innerWidth || 1024;

  const listPaneWidth = (): number => {
    const width = pageWidth();
    return width < NARROW ? width : 360;
  };

  const render = (): void => {
    const flows = catalog();
    const width = pageWidth();
    const wide = width >= NARROW;
    const selected = flows.find((flow) => flow.id === selectedId) ?? null;
    if (selectedId && !selected) selectedId = null;
    page.className = [
      'page',
      wide ? 'wide' : '',
      !wide && selected ? 'narrow-detail' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const domainsPresent = [
      ...new Set(
        flows
          .map((flow) => flow.domain)
          .filter((id) => id !== 'general' && id !== 'ui'),
      ),
    ].sort();
    const hasLayers = new Set(flows.map((flow) => flow.layer)).size > 1;
    const chipPool = pool({
      ignoreDomain: true,
      ignoreLayer: true,
      ignoreOutcome: true,
    });
    const domainCount = (id: string): number => {
      const base = pool({ ignoreDomain: true });
      return id === 'all'
        ? base.length
        : base.filter((flow) => flow.domain === id).length;
    };
    const layerCount = (id: string): number => {
      const base = pool({ ignoreLayer: true });
      return id === 'all'
        ? base.length
        : base.filter((flow) => flow.layer === id).length;
    };
    const passedCount = chipPool.filter(
      (flow) => outcomes.get(flow.id) === 'passed',
    ).length;
    const failedCount = chipPool.filter(
      (flow) => outcomes.get(flow.id) === 'failed',
    ).length;
    const notRun = chipPool.filter((flow) => !outcomes.has(flow.id)).length;
    const inView = domainFlows();
    const visible = filtered();
    const runnable = listOrder(visible).filter((flow) => isIncluded(flow));
    const manualCount = inView.filter((flow) => flow.excludeFromRunAll).length;
    const manualsExcluded = !filtersNarrowed() && manualCount > 0;
    const compactBack = listPaneWidth() < COMPACT_BACK;
    const wideFilters = listPaneWidth() >= WIDE_FILTERS;

    const domainChips = ['all', ...domainsPresent]
      .map((id) => {
        const label = id === 'all' ? 'All' : domainLabel(id);
        return `<button type="button" class="chip ${domain === id ? 'active' : ''}" data-domain="${escapeHtml(id)}">${escapeHtml(label)}<span class="count">${domainCount(id)}</span></button>`;
      })
      .join('');
    const layerControl = hasLayers
      ? `<div class="layers" data-runner-layers>${(
          [
            ['all', 'All'],
            ['mw', 'Network'],
            ['ui', 'UI'],
          ] as const
        )
          .map(
            ([id, label]) =>
              `<button type="button" class="layer ${layer === id ? 'active' : ''}" data-layer="${id}">${label}<span class="n">${layerCount(id)}</span></button>`,
          )
          .join('')}</div>`
      : '';
    const outcomeChip = (
      label: string,
      count: number,
      value: Outcome | null,
      tone: string,
    ): string => {
      const active = outcome === value;
      const disabled = value !== null && count === 0;
      return `<button type="button" class="outcome ${active ? 'active' : ''}" data-outcome="${value ?? 'all'}" style="--tone:${tone};${active ? `border-color:${tone}` : ''}" ${disabled ? 'disabled' : ''}><span class="dot" style="background:${tone}"></span>${label}<span class="n" style="color:${tone}">${count}</span></button>`;
    };

    const filters =
      domainsPresent.length > 0 || hasLayers || flows.length > 0
        ? `<div class="filters">
            ${
              wideFilters && domainsPresent.length > 0 && layerControl
                ? `<div class="filter-row"><div class="domains">${domainChips}</div>${layerControl}</div>`
                : `${domainsPresent.length > 0 ? `<div class="domains">${domainChips}</div>` : ''}${layerControl}`
            }
            <div class="outcomes" data-runner-outcomes>
              ${outcomeChip('All', chipPool.length, null, 'var(--muted-strong)')}
              ${outcomeChip('Passed', passedCount, 'passed', 'var(--green)')}
              ${outcomeChip('Failed', failedCount, 'failed', 'var(--warm)')}
              ${outcomeChip('Not run', notRun, 'notRun', 'var(--muted)')}
            </div>
          </div>
          <hr class="rule" />`
        : '';

    const header = searchOpen
      ? `<header class="list-head">
          <div class="search-head">
            <button type="button" class="icon-btn" data-runner-search-close aria-label="Close search">${ICONS.back}</button>
            <input data-runner-query placeholder="Search flows..." value="${escapeHtml(query)}" />
            ${query ? `<button type="button" class="icon-btn" data-runner-search-clear aria-label="Clear">${ICONS.close}</button>` : ''}
          </div>
        </header>`
      : `<header class="list-head">
          <button type="button" class="icon-btn back-icon" data-runner-back aria-label="Back to app" title="Back to app">${ICONS.back}</button>
          ${compactBack ? '' : '<span style="width:4px"></span>'}
          <p class="title">Fanny</p>
          <span class="spacer"></span>
          <button type="button" class="icon-btn" data-runner-search aria-label="Search flows" title="Search flows">${ICONS.search}</button>
          <button type="button" class="record" data-runner-record><span class="dot"></span>Record</button>
          <div class="menu">
            <button type="button" class="icon-btn" data-runner-header-more aria-label="More actions" title="More actions">${ICONS.more}</button>
            ${
              headerMenu
                ? `<div class="menu-pop" data-runner-header-menu>
                    <button type="button" disabled>Copy screen outline</button>
                    <button type="button" disabled>Paste</button>
                  </div>`
                : ''
            }
          </div>
        </header>`;

    const rows =
      visible.length === 0
        ? `<div class="empty"><div>No flows match search or filters.<div><button type="button" data-runner-clear>Clear search &amp; filters</button></div></div></div>`
        : listEntries(visible)
            .map((entry) => {
              if (entry.kind === 'header') {
                return `<div class="group"><div class="label"><span>${escapeHtml(entry.label.toUpperCase())}</span><span class="gcount">${entry.count}</span></div><hr /></div>`;
              }
              const flow = entry.flow;
              const steps = flow.steps?.length ?? 0;
              const recorded = outcomes.get(flow.id);
              const tags = [
                flow.layer === 'ui'
                  ? '<span class="tag">UI</span>'
                  : '<span class="tag">Network</span>',
                flow.mutates ? '<span class="tag write">Write</span>' : '',
                flow.excludeFromRunAll
                  ? '<span class="tag manual">Manual</span>'
                  : '',
                flow.host
                  ? `<span class="tag host">${escapeHtml(hostLabel)}</span>`
                  : '',
                recorded
                  ? `<span class="row-outcome ${recorded === 'passed' ? 'passed' : 'failed'}">${recorded === 'passed' ? 'Passed' : 'Failed'}</span>`
                  : '',
              ].join('');
              return `<div class="row ${selectedId === flow.id ? 'selected' : ''}" data-flow="${escapeHtml(flow.id)}">
                <input type="checkbox" data-include="${escapeHtml(flow.id)}" ${isIncluded(flow) ? 'checked' : ''} aria-label="Include ${escapeHtml(flow.name)}" />
                <button type="button" class="copy" data-select="${escapeHtml(flow.id)}">
                  <strong>${escapeHtml(flow.name)}</strong>
                  <span class="meta"><span class="steps">${steps} ${steps === 1 ? 'step' : 'steps'}</span>${tags}</span>
                </button>
                <span class="trail"><span class="status">${ICONS.remove}</span><span class="chev">${ICONS.chevron}</span></span>
              </div>`;
            })
            .join('');

    const captionBase = `${runnable.length} of ${inView.length} selected`;
    const caption =
      manualCount <= 0
        ? captionBase
        : manualsExcluded
          ? `${captionBase} · ${manualCount} Manual`
          : `${captionBase} · ${manualCount} Manual included`;

    const detail = selected
      ? renderDetail(selected, wide)
      : `<div class="detail-empty">Select a flow · ${flows.length} available</div>`;

    page.innerHTML = `
      <div class="list-pane">
        ${header}
        <hr class="rule" />
        ${filters}
        <div class="list" data-runner-list>${rows}</div>
        <hr class="rule" />
        <footer class="dock">
          <div class="dock-row">
            <button type="button" class="run" data-runner-run-all ${runnable.length === 0 ? 'disabled' : ''}>${ICONS.play}Run All (${runnable.length})</button>
            <div class="menu">
              <button type="button" class="more" data-runner-dock-more aria-label="More actions" disabled>${ICONS.more}</button>
              ${dockMenu ? '<div class="menu-pop"><button type="button" disabled>Reset</button></div>' : ''}
            </div>
          </div>
          <p class="caption">${escapeHtml(caption)}</p>
        </footer>
      </div>
      <div class="detail-pane" data-runner-detail>${detail}</div>
      ${summaryHtml}`;

    if (searchOpen) {
      const input = shadow.querySelector(
        '[data-runner-query]',
      ) as HTMLInputElement | null;
      input?.focus();
      if (input)
        input.setSelectionRange(input.value.length, input.value.length);
    }
  };

  const listOrder = (flows: FlowRunnerListItem[]): FlowRunnerListItem[] => {
    if (domain !== 'all') return flows;
    const byDomain = new Map<string, FlowRunnerListItem[]>();
    for (const flow of flows) {
      const list = byDomain.get(flow.domain) ?? [];
      list.push(flow);
      byDomain.set(flow.domain, list);
    }
    return [...byDomain.keys()].sort().flatMap((id) => byDomain.get(id) ?? []);
  };

  const listEntries = (
    flows: FlowRunnerListItem[],
  ): Array<
    | { kind: 'header'; label: string; count: number }
    | { kind: 'flow'; flow: FlowRunnerListItem }
  > => {
    if (domain !== 'all') {
      return flows.map((flow) => ({ kind: 'flow', flow }));
    }
    const ordered = listOrder(flows);
    const entries: Array<
      | { kind: 'header'; label: string; count: number }
      | { kind: 'flow'; flow: FlowRunnerListItem }
    > = [];
    let current = '';
    let bucket: FlowRunnerListItem[] = [];
    const flush = (): void => {
      if (!bucket.length) return;
      entries.push({
        kind: 'header',
        label: domainLabel(current),
        count: bucket.length,
      });
      for (const flow of bucket) entries.push({ kind: 'flow', flow });
      bucket = [];
    };
    for (const flow of ordered) {
      if (flow.domain !== current) {
        flush();
        current = flow.domain;
      }
      bucket.push(flow);
    }
    flush();
    return entries;
  };

  const renderDetail = (flow: FlowRunnerListItem, wide: boolean): string => {
    const steps = flow.steps ?? [];
    const stepLabel = `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`;
    return `<div class="detail">
      <div class="detail-head">
        ${wide ? '' : `<button type="button" class="icon-btn" data-runner-detail-back aria-label="Back to flows">${ICONS.arrow}</button>`}
        <div class="detail-copy">
          <strong>${escapeHtml(flow.name)}</strong>
          ${flow.description ? `<span>${escapeHtml(flow.description)}</span>` : ''}
        </div>
        <button type="button" class="detail-run" data-runner-run-one>${ICONS.playOne}Run</button>
      </div>
      <hr class="rule" />
      <div class="steps-list">
        ${steps
          .map(
            (step, index) => `<div class="step">
              <span class="idx">${index + 1}</span>
              <span class="pip"></span>
              <span class="name">${step.group ? `<span class="group-name">${escapeHtml(step.group)} · </span>` : ''}${escapeHtml(step.name)}</span>
            </div>`,
          )
          .join('')}
      </div>
      <hr class="rule" />
      <div class="detail-foot">Ready · ${stepLabel}</div>
    </div>`;
  };

  const open = (): void => {
    host.hidden = false;
    render();
  };
  const close = (): void => {
    host.hidden = true;
    searchOpen = false;
    headerMenu = false;
    dockMenu = false;
    selectedId = null;
  };

  shadow.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-runner-summary-close]')) {
      summaryHtml = '';
      summaryReport = null;
      summaryExporting = false;
      render();
      return;
    }
    if (target.closest('[data-runner-summary-export]')) {
      if (!summaryReport || summaryExporting) return;
      const button = shadow.querySelector(
        '[data-runner-summary-export]',
      ) as HTMLButtonElement | null;
      summaryExporting = true;
      if (button) {
        button.disabled = true;
        button.textContent = 'Exporting…';
      }
      downloadRunFile(doc, cucumberBatchFileName(), summaryReport);
      summaryExporting = false;
      if (button) {
        button.disabled = false;
        button.textContent = 'Export Cucumber';
      }
      return;
    }
    if (target.closest('[data-runner-summary-copy]')) {
      const text = summaryHtml.includes('data-copy')
        ? ((shadow.querySelector('[data-copy]') as HTMLElement | null)?.dataset
            .copy ?? '')
        : '';
      void doc.defaultView?.navigator.clipboard?.writeText(text);
      const failed = summaryHtml.includes('Copy failures');
      showNotice(failed ? 'Failures copied' : 'Summary copied');
      return;
    }
    if (target.closest('[data-runner-back]')) {
      close();
      if (history.state?.route === 'runner') history.back();
      return;
    }
    if (target.closest('[data-runner-search]')) {
      searchOpen = true;
      headerMenu = false;
      render();
      return;
    }
    if (target.closest('[data-runner-search-close]')) {
      searchOpen = false;
      query = '';
      render();
      return;
    }
    if (target.closest('[data-runner-search-clear]')) {
      query = '';
      render();
      return;
    }
    if (target.closest('[data-runner-record]')) {
      close();
      options.onRecord?.();
      return;
    }
    if (target.closest('[data-runner-header-more]')) {
      headerMenu = !headerMenu;
      dockMenu = false;
      render();
      return;
    }
    if (target.closest('[data-runner-dock-more]')) {
      return;
    }
    const domainBtn = target.closest('[data-domain]');
    if (domainBtn) {
      domain = domainBtn.getAttribute('data-domain') ?? 'all';
      included.clear();
      selectedId = null;
      render();
      return;
    }
    const layerBtn = target.closest('[data-layer]');
    if (layerBtn) {
      layer = layerBtn.getAttribute('data-layer') ?? 'all';
      included.clear();
      selectedId = null;
      render();
      return;
    }
    const outcomeBtn = target.closest('[data-outcome]') as HTMLElement | null;
    if (outcomeBtn && !outcomeBtn.hasAttribute('disabled')) {
      const next = outcomeBtn.getAttribute('data-outcome');
      const value = next === 'all' ? null : (next as Outcome);
      outcome = outcome === value ? null : value;
      if (next === 'all') outcome = null;
      included.clear();
      selectedId = null;
      render();
      return;
    }
    if (target.closest('[data-runner-clear]')) {
      query = '';
      searchOpen = false;
      domain = 'all';
      layer = 'all';
      outcome = null;
      included.clear();
      render();
      return;
    }
    const box = target.closest('[data-include]') as HTMLInputElement | null;
    if (box) {
      const id = box.getAttribute('data-include');
      const flow = catalog().find((item) => item.id === id);
      if (flow) included.set(flow.id, !isIncluded(flow));
      render();
      return;
    }
    const pick = target.closest('[data-select], [data-flow]');
    if (pick && !target.closest('[data-include]')) {
      const id =
        pick.getAttribute('data-select') ?? pick.getAttribute('data-flow');
      if (id) {
        selectedId = id;
        render();
      }
      return;
    }
    if (target.closest('[data-runner-detail-back]')) {
      selectedId = null;
      render();
      return;
    }
    if (target.closest('[data-runner-run-one]')) {
      if (!selectedId) return;
      const id = selectedId;
      close();
      void options.onRun([id]);
      return;
    }
    if (target.closest('[data-runner-run-all]')) {
      const ids = listOrder(filtered())
        .filter((flow) => isIncluded(flow))
        .map((flow) => flow.id);
      if (!ids.length) return;
      close();
      void options.onRun(ids);
      return;
    }
    if (headerMenu && !target.closest('.menu')) {
      headerMenu = false;
      render();
    }
  });

  shadow.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches('[data-runner-query]')) return;
    query = target.value;
    included.clear();
    render();
  });

  const onResize = (): void => {
    if (!host.hidden) render();
  };
  doc.defaultView?.addEventListener('resize', onResize);

  const showNotice = (title: string): void => {
    shadow.querySelector('[data-runner-notice]')?.remove();
    const notice = doc.createElement('div');
    notice.className = 'notice';
    notice.dataset.runnerNotice = '';
    notice.textContent = title;
    shadow.append(notice);
    if (noticeTimer) doc.defaultView?.clearTimeout(noticeTimer);
    noticeTimer = doc.defaultView?.setTimeout(() => notice.remove(), 2000);
  };

  return {
    enabled: true,
    open,
    close,
    recordResults(results) {
      for (const result of results) outcomes.set(result.id, result.outcome);
      if (!host.hidden) render();
    },
    showFlow(id) {
      selectedId = id;
      summaryHtml = '';
      summaryReport = null;
      summaryExporting = false;
      host.hidden = false;
      render();
    },
    showRunAllSummary(summary) {
      summaryReport = summary.runs?.length
        ? toCucumberReport(summary.runs, { elapsedMs: summary.elapsedMs })
        : null;
      summaryExporting = false;
      const passed = summary.results.filter(
        (row) => row.outcome === 'passed',
      ).length;
      const failed = summary.results.filter(
        (row) => row.outcome === 'failed',
      ).length;
      const blocked = summary.results.filter(
        (row) => row.outcome === 'blocked',
      ).length;
      const failures = summary.results.filter(
        (row) => row.outcome !== 'passed',
      );
      const stopped = summary.results.some((row) => row.outcome === 'stopped');
      const verdict =
        failed === 0 && blocked === 0 && !stopped
          ? 'All passed'
          : failed > 0
            ? `${failed} failed`
            : stopped
              ? 'Stopped'
              : `${blocked} blocked`;
      const flowWord = summary.results.length === 1 ? 'flow' : 'flows';
      const copy = [
        'Run All summary',
        summary.stoppedAfter != null
          ? `Stopped after ${summary.stoppedAfter} of ${summary.total}`
          : '',
        `Passed ${passed} · Failed ${failed} · Blocked ${blocked}`,
        `Elapsed ${formatElapsed(summary.elapsedMs)}`,
        '',
        ...summary.results.map((row) => {
          const label = row.outcome.toUpperCase();
          return `[${label}] ${row.name} (${row.stepTotal} steps)`;
        }),
      ]
        .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
        .join('\n');
      const failCopy = failures
        .map(
          (row) =>
            `${row.name}: ${[row.failedStepName, row.message].filter(Boolean).join(' · ')}`,
        )
        .join('\n');
      const copyLabel = failures.length ? 'Copy failures' : 'Copy summary';
      summaryHtml = `<div class="summary-backdrop" data-runner-summary>
        <div class="summary" role="dialog" aria-labelledby="run-all-summary">
          <h2 id="run-all-summary">Run All summary</h2>
          <p class="verdict">${escapeHtml(verdict)} · ${escapeHtml(formatElapsed(summary.elapsedMs))} · ${summary.results.length} ${flowWord}</p>
          <p>${passed} passed · ${failed} failed · ${blocked} blocked</p>
          <ul>${summary.results
            .map((row) => {
              const steps =
                row.stepTotal === 1 ? '1 step' : `${row.stepTotal} steps`;
              const detail =
                row.outcome === 'passed'
                  ? ''
                  : ` · ${escapeHtml([row.failedStepName, row.message].filter(Boolean).join(' · '))}`;
              return `<li>${escapeHtml(row.name)} · ${steps}${detail}</li>`;
            })
            .join('')}</ul>
          ${
            summaryReport
              ? `<div class="export"><button type="button" data-runner-summary-export${
                  summaryExporting ? ' disabled' : ''
                }>${summaryExporting ? 'Exporting…' : 'Export Cucumber'}</button></div>`
              : ''
          }
          <div class="actions">
            <button type="button" data-runner-summary-copy data-copy="${escapeHtml(failures.length ? failCopy : copy)}">${copyLabel}</button>
            <button type="button" class="primary" data-runner-summary-close>Close</button>
          </div>
        </div>
      </div>`;
      host.hidden = false;
      render();
    },
    destroy() {
      doc.defaultView?.removeEventListener('resize', onResize);
      if (noticeTimer) doc.defaultView?.clearTimeout(noticeTimer);
      host.remove();
    },
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Hand the NDJSON to the browser as a download, matching Flutter web. */
function downloadRunFile(
  doc: Document,
  fileName: string,
  contents: string,
): void {
  const view = doc.defaultView;
  if (!view) return;
  const blob = new Blob([contents], { type: 'application/x-ndjson' });
  const url = view.URL.createObjectURL(blob);
  const anchor = doc.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  doc.body.append(anchor);
  anchor.click();
  anchor.remove();
  view.URL.revokeObjectURL(url);
}
