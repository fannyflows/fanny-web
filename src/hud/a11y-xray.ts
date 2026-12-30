/**
 * Accessibility X-Ray overlay and scan, matching Flutter UiFlowA11yXrayOverlay.
 */

import { accessibleName, ariaRole } from '../dom/role.js';
import { isVisible } from '../dom/visible.js';
import { allElements } from '../dom/walk.js';
import { HudColors, HudMetrics } from './theme.js';

export type A11yIssueKind = 'touchTarget' | 'missingLabel' | 'lowContrast';

export type A11yFinding = {
  kind: A11yIssueKind;
  rect: DOMRect;
  message: string;
  summary: string;
};

export type A11yAuditReport = {
  findings: A11yFinding[];
  contrastChecked: boolean;
  contrastSkippedReason?: string;
  minTargetSize: number;
  counts: Record<A11yIssueKind, number>;
};

export type A11yScanOptions = {
  minTargetSize?: number;
};

const INTERACTIVE_SELECTOR =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="radio"], [role="switch"], [contenteditable="true"]';

const KIND_COLOR: Record<A11yIssueKind, string> = {
  touchTarget: HudColors.warm,
  missingLabel: HudColors.highlight,
  lowContrast: '#CA8A04',
};

const KIND_SHORT: Record<A11yIssueKind, string> = {
  touchTarget: 'Touch',
  missingLabel: 'Label',
  lowContrast: 'Contrast',
};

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

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (value: number): number => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function parseCssColor(
  value: string,
): { r: number; g: number; b: number; a: number } | null {
  const m = value.match(
    /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i,
  );
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] == null ? 1 : Number(m[4]),
  };
}

function contrastRatio(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
): number {
  const l1 = relativeLuminance(a.r, a.g, a.b);
  const l2 = relativeLuminance(b.r, b.g, b.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function backgroundColor(
  el: Element,
): { r: number; g: number; b: number } | null {
  let node: Element | null = el;
  while (node) {
    if (isToolChrome(node)) break;
    const style = getComputedStyle(node);
    const parsed = parseCssColor(style.backgroundColor);
    if (parsed && parsed.a > 0.05) {
      return { r: parsed.r, g: parsed.g, b: parsed.b };
    }
    node = node.parentElement;
  }
  return { r: 255, g: 255, b: 255 };
}

function summaryOf(el: Element): string {
  const name = accessibleName(el).trim();
  if (name) return name.slice(0, 40);
  const role = ariaRole(el);
  return role ? `<${role}>` : el.tagName.toLowerCase();
}

function isInteractive(el: Element): boolean {
  if (el.matches(INTERACTIVE_SELECTOR)) return true;
  if (el instanceof HTMLImageElement) {
    return el.hasAttribute('onclick') || el.tabIndex >= 0;
  }
  return false;
}

/** Scan the page for touch-target, label, and contrast issues. */
export function scanA11y(
  root: ParentNode,
  options: A11yScanOptions = {},
): A11yAuditReport {
  const minTargetSize = options.minTargetSize ?? 48;
  const findings: A11yFinding[] = [];
  let contrastChecked = false;
  let contrastSkippedReason: string | undefined;

  for (const el of allElements(root)) {
    if (!(el instanceof Element) || isToolChrome(el) || !isVisible(el)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 0.5 || rect.height < 0.5) continue;

    if (isInteractive(el)) {
      if (rect.width < minTargetSize || rect.height < minTargetSize) {
        findings.push({
          kind: 'touchTarget',
          rect,
          summary: summaryOf(el),
          message: `Touch target ${Math.round(rect.width)}×${Math.round(rect.height)} is below ${minTargetSize}×${minTargetSize}`,
        });
      }

      const named =
        accessibleName(el).trim() ||
        (el instanceof HTMLImageElement ? el.alt.trim() : '');
      if (!named) {
        findings.push({
          kind: 'missingLabel',
          rect,
          summary: summaryOf(el),
          message:
            'Interactive control has no semantic label, tooltip, or value',
        });
      }
    }

    const style = getComputedStyle(el);
    const fontSize = Number.parseFloat(style.fontSize) || 0;
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text && fontSize > 0) {
      const fg = parseCssColor(style.color);
      const bg = backgroundColor(el);
      if (fg && bg) {
        contrastChecked = true;
        const ratio = contrastRatio(fg, bg);
        const large = fontSize >= 18 || (fontWeight >= 700 && fontSize >= 14);
        const min = large ? 3.0 : 4.5;
        if (ratio < min) {
          findings.push({
            kind: 'lowContrast',
            rect,
            summary: summaryOf(el),
            message: `Contrast ${ratio.toFixed(2)}:1 is below WCAG AA ${min}:1`,
          });
        }
      } else if (!contrastSkippedReason) {
        contrastSkippedReason = 'Could not sample foreground/background colors';
      }
    }
  }

  if (!contrastChecked && !contrastSkippedReason) {
    contrastSkippedReason = 'No text nodes available for contrast sampling';
  }

  const counts: Record<A11yIssueKind, number> = {
    touchTarget: 0,
    missingLabel: 0,
    lowContrast: 0,
  };
  for (const finding of findings) counts[finding.kind]++;

  return {
    findings,
    contrastChecked,
    ...(contrastSkippedReason && !contrastChecked
      ? { contrastSkippedReason }
      : {}),
    minTargetSize,
    counts,
  };
}

export type A11yXrayOverlay = {
  readonly root: HTMLElement;
  setReport(report: A11yAuditReport | null): void;
  setActive(active: boolean): void;
  rescan(): void;
  destroy(): void;
};

export type A11yXrayCallbacks = {
  onExit: () => void;
  scanRoot?: ParentNode;
};

/** Full-screen Accessibility X-Ray over the host page. */
export function createA11yXrayOverlay(
  doc: Document,
  callbacks: A11yXrayCallbacks,
): A11yXrayOverlay {
  const root = doc.createElement('div');
  root.dataset.fannyToolChrome = 'a11y-xray';
  root.hidden = true;
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483000',
    pointerEvents: 'none',
  });

  const style = doc.createElement('style');
  style.textContent = `
    .ax-paint { position:absolute; inset:0; pointer-events:none; }
    .ax-box {
      position:absolute; box-sizing:border-box; border-radius: ${HudMetrics.radiusCompact}px;
      border-style:solid;
    }
    .ax-badge {
      position:absolute; font:700 10px/1.1 ui-sans-serif, system-ui, sans-serif;
      color:#fff; padding:2px 4px; border-radius:4px; transform:translateY(-100%);
      margin-top:-4px;
    }
    .ax-panel {
      position:absolute; left:8px; right:8px; bottom:8px; margin:0 auto;
      max-width:380px; max-height:340px; display:flex; flex-direction:column;
      background: rgba(26,26,26,0.96); color:#fff; pointer-events:auto;
      border-radius: ${HudMetrics.radius}px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.28);
      font: 12px/1.35 ui-sans-serif, system-ui, sans-serif;
      overflow:hidden;
    }
    .ax-head {
      display:flex; align-items:center; gap:4px; padding:8px 4px 4px 12px;
      font-weight:600;
    }
    .ax-head .title { flex:1; min-width:0; }
    .ax-head button {
      width:32px; height:32px; border:0; background:transparent; color:#fff;
      cursor:pointer; border-radius:4px; font:inherit;
    }
    .ax-kinds { display:flex; flex-wrap:wrap; gap:6px; padding:0 10px 6px; }
    .ax-kind {
      border:0; border-radius:4px; padding:4px 8px; cursor:pointer; font:inherit;
      color:#fff;
    }
    .ax-kind.off { opacity:0.45; }
    .ax-list { overflow:auto; padding:0 8px 8px; flex:1; min-height:0; }
    .ax-row {
      display:block; width:100%; text-align:left; border:0; border-radius:4px;
      padding:8px; margin:0 0 4px; background:transparent; color:#fff;
      cursor:pointer; font:inherit;
    }
    .ax-row.selected { background: rgba(255,255,255,0.12); }
    .ax-row .kind { font-weight:600; margin-right:6px; }
    .ax-note { padding:0 12px 10px; opacity:0.75; font-size:11px; }
  `;

  const paint = doc.createElement('div');
  paint.className = 'ax-paint';
  paint.dataset.a11yXrayPaint = '';
  const panel = doc.createElement('div');
  panel.className = 'ax-panel';
  panel.dataset.a11yXrayPanel = '';

  root.append(style, paint, panel);
  doc.body.append(root);

  let report: A11yAuditReport | null = null;
  let visibleKinds = new Set<A11yIssueKind>([
    'touchTarget',
    'missingLabel',
    'lowContrast',
  ]);
  let selectedIndex: number | null = null;

  const scanRoot = callbacks.scanRoot ?? doc;

  const render = (): void => {
    paint.replaceChildren();
    const findings = report?.findings ?? [];
    const visible = findings
      .map((finding, index) => ({ finding, index }))
      .filter(({ finding }) => visibleKinds.has(finding.kind));

    for (const { finding, index } of visible) {
      const color = KIND_COLOR[finding.kind];
      const selected = index === selectedIndex;
      const box = doc.createElement('div');
      box.className = 'ax-box';
      const pad = selected ? 2 : 0;
      box.style.left = `${finding.rect.left - pad}px`;
      box.style.top = `${finding.rect.top - pad}px`;
      box.style.width = `${finding.rect.width + pad * 2}px`;
      box.style.height = `${finding.rect.height + pad * 2}px`;
      box.style.borderWidth = selected ? '2.5px' : '1.8px';
      box.style.borderColor = color;
      box.style.background = selected
        ? color.replace(')', ', 0.28)').replace('rgb', 'rgba').replace('#', '')
        : '';
      // Use hex with alpha via color-mix-like fallback:
      box.style.backgroundColor = selected ? `${color}47` : `${color}24`;
      const badge = doc.createElement('div');
      badge.className = 'ax-badge';
      badge.textContent = KIND_SHORT[finding.kind];
      badge.style.background = color;
      badge.style.left = '0';
      badge.style.top = '0';
      box.append(badge);
      paint.append(box);
    }

    panel.replaceChildren();
    const total = findings.length;
    const head = doc.createElement('div');
    head.className = 'ax-head';
    const title = doc.createElement('div');
    title.className = 'title';
    title.textContent =
      total === 0
        ? 'A11y X-Ray · no issues'
        : `A11y X-Ray · ${total} issue${total === 1 ? '' : 's'}`;
    const rescan = doc.createElement('button');
    rescan.type = 'button';
    rescan.setAttribute('aria-label', 'Rescan');
    rescan.dataset.a11yXrayRescan = '';
    rescan.textContent = '↻';
    rescan.addEventListener('click', () => {
      report = scanA11y(scanRoot);
      selectedIndex = null;
      render();
    });
    const exit = doc.createElement('button');
    exit.type = 'button';
    exit.setAttribute('aria-label', 'Close X-Ray');
    exit.dataset.a11yXrayExit = '';
    exit.textContent = '×';
    exit.addEventListener('click', () => callbacks.onExit());
    head.append(title, rescan, exit);
    panel.append(head);

    const kinds = doc.createElement('div');
    kinds.className = 'ax-kinds';
    for (const kind of [
      'touchTarget',
      'missingLabel',
      'lowContrast',
    ] as A11yIssueKind[]) {
      const chip = doc.createElement('button');
      chip.type = 'button';
      chip.className = visibleKinds.has(kind) ? 'ax-kind' : 'ax-kind off';
      chip.style.background = `${KIND_COLOR[kind]}99`;
      chip.textContent = `${KIND_SHORT[kind]} ${report?.counts[kind] ?? 0}`;
      chip.addEventListener('click', () => {
        if (visibleKinds.has(kind)) visibleKinds.delete(kind);
        else visibleKinds.add(kind);
        visibleKinds = new Set(visibleKinds);
        render();
      });
      kinds.append(chip);
    }
    panel.append(kinds);

    if (report && !report.contrastChecked && report.contrastSkippedReason) {
      const note = doc.createElement('div');
      note.className = 'ax-note';
      note.textContent = report.contrastSkippedReason;
      panel.append(note);
    }

    const list = doc.createElement('div');
    list.className = 'ax-list';
    for (const { finding, index } of visible) {
      const row = doc.createElement('button');
      row.type = 'button';
      row.className = index === selectedIndex ? 'ax-row selected' : 'ax-row';
      row.innerHTML = `<span class="kind">${KIND_SHORT[finding.kind]}</span>${escapeHtml(
        finding.summary || finding.message,
      )}`;
      row.addEventListener('click', () => {
        selectedIndex = index;
        render();
      });
      list.append(row);
    }
    panel.append(list);
  };

  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !root.hidden) callbacks.onExit();
  };
  doc.addEventListener('keydown', onKey);

  return {
    root,
    setReport(next) {
      report = next;
      selectedIndex = null;
      render();
    },
    setActive(active) {
      root.hidden = !active;
      if (active) {
        report = scanA11y(scanRoot);
        selectedIndex = null;
        render();
      }
    },
    rescan() {
      report = scanA11y(scanRoot);
      selectedIndex = null;
      render();
    },
    destroy() {
      doc.removeEventListener('keydown', onKey);
      root.remove();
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
