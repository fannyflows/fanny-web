/**
 * Live finder extraction for Inspect mode, matching Flutter FinderInspector.
 */

import { findElements } from '../dom/find.js';
import { accessibleName, ariaRole } from '../dom/role.js';
import { accessibleLabel, isVisible, visibleText } from '../dom/visible.js';
import { DEFAULT_TEST_ID_ATTRIBUTE } from '../web.js';
import { HudColors, HudMetrics } from './theme.js';

export type FinderKind = 'key' | 'identifier' | 'text' | 'label' | 'role';

export type FinderCandidate = {
  kind: FinderKind;
  params: Record<string, unknown>;
  matchCount: number;
  rank: number;
  role?: string;
  readonly isUnique: boolean;
  readonly uniquenessLabel: string;
  readonly kindLabel: string;
  readonly valueLabel: string;
  readonly stepParams: Record<string, unknown>;
};

export type FinderInspection = {
  target: Element;
  rect: DOMRect;
  candidates: FinderCandidate[];
  selectedIndex: number;
};

export type FinderInspectorOptions = {
  testIdAttribute?: string;
};

const KIND_RANK: Record<FinderKind, number> = {
  key: 0,
  identifier: 1,
  role: 2,
  text: 3,
  label: 4,
};

const INTERACTIVE =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [contenteditable="true"]';

function candidateOf(
  kind: FinderKind,
  params: Record<string, unknown>,
  matchCount: number,
  rank: number,
  role?: string,
): FinderCandidate {
  const isUnique = matchCount === 1;
  const value =
    (typeof params[kind] === 'string' && params[kind]
      ? String(params[kind])
      : '') ||
    (typeof params.label === 'string' ? params.label : '') ||
    (typeof params.text === 'string' ? params.text : '') ||
    role ||
    '';
  return {
    kind,
    params,
    matchCount,
    rank,
    role,
    isUnique,
    uniquenessLabel: isUnique ? 'Unique' : `${matchCount} matches`,
    kindLabel: kind,
    valueLabel: value,
    get stepParams() {
      return { ...params };
    },
  };
}

function isToolChrome(el: Element): boolean {
  let node: Element | null = el;
  while (node) {
    if (
      node.hasAttribute('data-fanny-tool-chrome') ||
      node.hasAttribute('data-fanny-hud') ||
      node.hasAttribute('data-fanny-narration') ||
      node.closest?.(
        '[data-fanny-tool-chrome], [data-fanny-hud], [data-fanny-narration]',
      )
    ) {
      return true;
    }
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? (root.host as Element) : null;
  }
  return false;
}

function highlightTarget(start: Element): Element {
  let shell: Element | null = null;
  let keyed: Element | null = null;
  let node: Element | null = start;
  while (node && node !== node.ownerDocument?.documentElement) {
    if (isToolChrome(node)) break;
    if (!shell && node.matches(INTERACTIVE)) shell = node;
    const testId = node.getAttribute(DEFAULT_TEST_ID_ATTRIBUTE);
    if (!keyed && testId) keyed = node;
    node = node.parentElement;
  }
  return shell ?? keyed ?? start;
}

function elementsAtPoint(doc: Document, x: number, y: number): Element[] {
  if (typeof doc.elementsFromPoint === 'function') {
    const stack = doc.elementsFromPoint(x, y);
    if (stack.length > 0) {
      return stack.filter((el) => el instanceof Element && !isToolChrome(el));
    }
  }
  if (typeof doc.elementFromPoint === 'function') {
    const hit = doc.elementFromPoint(x, y);
    if (hit instanceof Element && !isToolChrome(hit)) return [hit];
  }
  // jsdom has no hit-testing: fall back to the smallest visible box that
  // contains the point so unit tests can still exercise inspectAt.
  let best: Element | undefined;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const el of Array.from(doc.body?.querySelectorAll('*') ?? [])) {
    if (!(el instanceof Element) || isToolChrome(el) || !isVisible(el)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (
      x >= rect.left &&
      x <= rect.right &&
      y >= rect.top &&
      y <= rect.bottom
    ) {
      const area = rect.width * rect.height;
      if (area > 0 && area < bestArea) {
        bestArea = area;
        best = el;
      }
    }
  }
  return best ? [best] : [];
}

function countMatches(
  params: Record<string, unknown>,
  root: ParentNode,
  options: FinderInspectorOptions,
  role?: string,
): { count: number; index?: number; target?: Element } {
  try {
    const found = findElements(params, {
      root,
      testIdAttribute: options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE,
      role,
      requireVisible: true,
    });
    return { count: found.matches.length, target: found.picked };
  } catch {
    return { count: 0 };
  }
}

function indexAmong(
  params: Record<string, unknown>,
  el: Element,
  root: ParentNode,
  options: FinderInspectorOptions,
  role?: string,
): number | undefined {
  try {
    const found = findElements(params, {
      root,
      testIdAttribute: options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE,
      role,
      requireVisible: true,
    });
    const index = found.matches.indexOf(el);
    return index >= 0 ? index : undefined;
  } catch {
    return undefined;
  }
}

/** Candidate finders for one element, best unique first. */
export function candidatesFor(
  element: Element,
  root: ParentNode,
  options: FinderInspectorOptions = {},
): FinderCandidate[] {
  const attr = options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE;
  const raw: {
    kind: FinderKind;
    params: Record<string, unknown>;
    role?: string;
  }[] = [];

  const testId = element.getAttribute(attr)?.trim();
  if (testId) {
    raw.push({ kind: 'key', params: { key: testId } });
    raw.push({ kind: 'identifier', params: { identifier: testId } });
  }

  const role = ariaRole(element);
  const name = accessibleName(element).trim();
  if (role && name) {
    raw.push({
      kind: 'role',
      params: { label: name },
      role,
    });
  } else if (role) {
    raw.push({ kind: 'role', params: {}, role });
  }

  const text = visibleText(element).trim();
  if (text) raw.push({ kind: 'text', params: { text } });

  const label = accessibleLabel(element).trim() || name;
  if (label) raw.push({ kind: 'label', params: { label } });

  const evaluated: FinderCandidate[] = [];
  for (const item of raw) {
    const base = { ...item.params };
    const { count } = countMatches(base, root, options, item.role);
    let params = base;
    const matchCount = count <= 0 ? 1 : count;
    if (count > 1) {
      const index = indexAmong(base, element, root, options, item.role);
      if (index != null) params = { ...base, index };
    }
    const uniqueBoost = matchCount === 1 ? 0 : 100;
    evaluated.push(
      candidateOf(
        item.kind,
        params,
        matchCount,
        uniqueBoost + (KIND_RANK[item.kind] ?? 99),
        item.role,
      ),
    );
  }

  evaluated.sort((a, b) => {
    const byRank = a.rank - b.rank;
    if (byRank !== 0) return byRank;
    return a.valueLabel.localeCompare(b.valueLabel);
  });
  return evaluated;
}

/** Hit-test and build a ranked inspection, or null on a miss. */
export function inspectAt(
  clientX: number,
  clientY: number,
  root: ParentNode,
  options: FinderInspectorOptions = {},
): FinderInspection | null {
  const doc =
    root instanceof Document
      ? root
      : ((root as Element).ownerDocument ?? document);
  const hits = elementsAtPoint(doc, clientX, clientY);
  let best: Element | undefined;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const el of hits) {
    if (!isVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    const area = rect.width * rect.height;
    if (area > 0 && area <= bestArea) {
      bestArea = area;
      best = el;
    }
  }
  if (!best) return null;
  const target = highlightTarget(best);
  const rect = target.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const list = candidatesFor(target, root, options);
  return {
    target,
    rect,
    candidates: list,
    selectedIndex: 0,
  };
}

export function selectCandidate(
  inspection: FinderInspection,
  index: number,
): FinderInspection {
  if (index < 0 || index >= inspection.candidates.length) return inspection;
  return { ...inspection, selectedIndex: index };
}

/** Pretty JSON for one step (`ui.tap` / `ui.waitFor` / `ui.readText`). */
export function stepJson(input: {
  action: string;
  params: Record<string, unknown>;
  name?: string;
  role?: string;
}): string {
  const finderName =
    input.name ?? finderNameOf(input.params) ?? input.role ?? 'step';
  const prefix =
    input.action === 'ui.waitFor'
      ? 'wait'
      : input.action === 'ui.readText'
        ? 'read'
        : 'tap';
  const step: Record<string, unknown> = {
    id: `${prefix}_inspect`,
    name: finderName,
    action: input.action,
    params: { ...input.params },
  };
  if (input.role) {
    step.extensions = { web: { role: input.role } };
  }
  return JSON.stringify(step, null, 2);
}

function finderNameOf(params: Record<string, unknown>): string | undefined {
  for (const key of ['key', 'identifier', 'l10n', 'text', 'label'] as const) {
    const value = params[key];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

export type FinderInspectorOverlay = {
  readonly root: HTMLElement;
  setInspection(inspection: FinderInspection | null): void;
  setActive(active: boolean): void;
  destroy(): void;
};

export type FinderInspectorCallbacks = {
  onExit: () => void;
  root?: ParentNode;
  options?: FinderInspectorOptions;
};

/** Full-screen inspect chrome over the host page. */
export function createFinderInspectorOverlay(
  doc: Document,
  callbacks: FinderInspectorCallbacks,
): FinderInspectorOverlay {
  const root = doc.createElement('div');
  root.dataset.fannyToolChrome = 'inspect';
  root.hidden = true;
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483000',
    pointerEvents: 'auto',
  });

  const style = doc.createElement('style');
  style.textContent = `
    .fi-dim { position:absolute; inset:0; background: rgba(26,26,26,0.08); }
    .fi-hi {
      position:absolute; box-sizing:border-box; pointer-events:none;
      border: 2.5px solid ${HudColors.highlight};
      background: rgba(37,99,235,0.12);
      border-radius: ${HudMetrics.radiusCompact}px;
    }
    .fi-panel {
      position:absolute; left:8px; right:8px; bottom:8px; margin:0 auto;
      max-width:360px; max-height:320px; display:flex; flex-direction:column;
      background: rgba(26,26,26,0.96); color:#fff;
      border-radius: ${HudMetrics.radius}px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.28);
      font: 12px/1.35 ui-sans-serif, system-ui, sans-serif;
      overflow:hidden;
    }
    .fi-head {
      display:flex; align-items:center; gap:8px; padding:8px 4px 4px 12px;
      font-weight:600;
    }
    .fi-head button {
      width:32px; height:32px; border:0; background:transparent; color:#fff;
      cursor:pointer; border-radius:4px;
    }
    .fi-list { overflow:auto; padding:0 8px 4px; flex:1; min-height:0; }
    .fi-row {
      display:flex; align-items:center; gap:8px; padding:8px;
      border-radius: ${HudMetrics.radiusCompact}px; cursor:pointer; border:0;
      width:100%; background:transparent; color:#fff; text-align:left; font:inherit;
    }
    .fi-row.selected { background: rgba(37,99,235,0.22); }
    .fi-chip {
      padding:2px 6px; border-radius:4px; background: rgba(255,255,255,0.12);
      font-size:10px; font-weight:600;
    }
    .fi-value { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .fi-uniq { opacity:0.78; font-size:11px; }
    .fi-hint { padding:4px 12px 12px; opacity:0.78; }
    .fi-actions {
      display:flex; flex-wrap:wrap; gap:6px; padding:8px;
      border-top:1px solid rgba(255,255,255,0.16);
    }
    .fi-actions button {
      border:0; border-radius: ${HudMetrics.radiusCompact}px; padding:6px 10px;
      background: rgba(255,255,255,0.12); color:#fff; cursor:pointer; font:inherit;
    }
    .fi-actions button.copied { background: rgba(21,128,61,0.28); }
  `;

  const dim = doc.createElement('div');
  dim.className = 'fi-dim';
  const highlight = doc.createElement('div');
  highlight.className = 'fi-hi';
  highlight.hidden = true;
  const panel = doc.createElement('div');
  panel.className = 'fi-panel';
  panel.dataset.finderInspectorPanel = '';

  root.append(style, dim, highlight, panel);
  doc.body.append(root);

  let inspection: FinderInspection | null = null;
  let copiedAction: string | null = null;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  const searchRoot = callbacks.root ?? doc;

  const renderPanel = (): void => {
    const candidates = inspection?.candidates ?? [];
    const selected = candidates[inspection?.selectedIndex ?? 0];
    const title =
      inspection == null
        ? 'Tap a widget to inspect'
        : candidates.length === 0
          ? 'No finder for this widget'
          : 'Finder candidates';

    panel.replaceChildren();
    const head = doc.createElement('div');
    head.className = 'fi-head';
    const titleEl = doc.createElement('div');
    titleEl.style.flex = '1';
    titleEl.textContent = title;
    const exit = doc.createElement('button');
    exit.type = 'button';
    exit.setAttribute('aria-label', 'Exit Inspect');
    exit.dataset.finderInspectorExit = '';
    exit.textContent = '×';
    exit.addEventListener('click', () => callbacks.onExit());
    head.append(titleEl, exit);
    panel.append(head);

    if (candidates.length === 0) {
      const hint = doc.createElement('div');
      hint.className = 'fi-hint';
      hint.textContent =
        inspection == null
          ? 'Tap any control in the app. Fanny lists key, text, label, and role finders with live uniqueness.'
          : 'No portable finder for this widget.';
      panel.append(hint);
      return;
    }

    const list = doc.createElement('div');
    list.className = 'fi-list';
    candidates.forEach((candidate, index) => {
      const row = doc.createElement('button');
      row.type = 'button';
      row.className =
        index === (inspection?.selectedIndex ?? 0)
          ? 'fi-row selected'
          : 'fi-row';
      const chip = doc.createElement('span');
      chip.className = 'fi-chip';
      chip.textContent = candidate.kindLabel;
      const value = doc.createElement('span');
      value.className = 'fi-value';
      value.textContent = candidate.valueLabel;
      const uniq = doc.createElement('span');
      uniq.className = 'fi-uniq';
      uniq.textContent = candidate.uniquenessLabel;
      row.append(chip, value, uniq);
      row.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!inspection) return;
        inspection = selectCandidate(inspection, index);
        renderPanel();
      });
      list.append(row);
    });
    panel.append(list);

    if (selected) {
      const actions = doc.createElement('div');
      actions.className = 'fi-actions';
      for (const action of ['ui.tap', 'ui.waitFor', 'ui.readText'] as const) {
        const chip = doc.createElement('button');
        chip.type = 'button';
        const short = action.replace('ui.', '');
        chip.textContent = copiedAction === action ? 'Copied' : short;
        chip.classList.toggle('copied', copiedAction === action);
        chip.addEventListener('click', (event) => {
          event.stopPropagation();
          const json = stepJson({
            action,
            params: selected.stepParams,
            role: selected.role,
          });
          void doc.defaultView?.navigator.clipboard?.writeText(json);
          copiedAction = action;
          if (copiedTimer) clearTimeout(copiedTimer);
          copiedTimer = setTimeout(() => {
            copiedAction = null;
            renderPanel();
          }, 1200);
          renderPanel();
        });
        actions.append(chip);
      }
      panel.append(actions);
    }
  };

  const placeHighlight = (): void => {
    if (!inspection) {
      highlight.hidden = true;
      return;
    }
    const pad = 3;
    const rect = inspection.rect;
    highlight.hidden = false;
    highlight.style.top = `${rect.top - pad}px`;
    highlight.style.left = `${rect.left - pad}px`;
    highlight.style.width = `${Math.max(rect.width + pad * 2, 8)}px`;
    highlight.style.height = `${Math.max(rect.height + pad * 2, 8)}px`;
  };

  const renderAll = (): void => {
    placeHighlight();
    renderPanel();
  };

  dim.addEventListener('click', (event) => {
    inspection = inspectAt(
      event.clientX,
      event.clientY,
      searchRoot,
      callbacks.options,
    );
    renderAll();
  });

  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !root.hidden) callbacks.onExit();
  };
  doc.addEventListener('keydown', onKey);

  return {
    root,
    setInspection(next) {
      inspection = next;
      renderAll();
    },
    setActive(active) {
      root.hidden = !active;
      if (!active) {
        inspection = null;
        renderAll();
      } else {
        renderAll();
      }
    },
    destroy() {
      if (copiedTimer) clearTimeout(copiedTimer);
      doc.removeEventListener('keydown', onKey);
      root.remove();
    },
  };
}
