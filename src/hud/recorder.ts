import { isPasswordField, isVisible, visibleText } from '../dom/visible.js';
import { accessibleLabel } from '../dom/visible.js';

export type RecordedStep = {
  id: string;
  name: string;
  action: string;
  params: Record<string, unknown>;
  sensitive?: boolean;
};

export type HudRecorder = {
  readonly recording: boolean;
  start(): void;
  stop(): void;
  steps(): RecordedStep[];
  suggestions(): RecordedStep[];
  acceptSuggestions(): void;
  catalogJson(): string;
  destroy(): void;
};

const HOST_ATTR = 'data-fanny-hud';

function finderFor(el: Element): Record<string, unknown> {
  const identifier = el.getAttribute('data-testid');
  if (identifier) return { identifier };
  const label = accessibleLabel(el).trim();
  if (label) return { label };
  const text = visibleText(el).trim();
  if (text) return { text };
  return {};
}

function interactiveTarget(event: Event): Element | undefined {
  const path = event.composedPath();
  for (const node of path) {
    if (!(node instanceof Element)) continue;
    if (node.closest(`[${HOST_ATTR}]`)) return undefined;
    if (
      node instanceof HTMLButtonElement ||
      node instanceof HTMLAnchorElement ||
      node instanceof HTMLInputElement ||
      node instanceof HTMLTextAreaElement ||
      node instanceof HTMLSelectElement ||
      node.getAttribute('role') === 'button' ||
      node.hasAttribute('data-testid')
    ) {
      return node;
    }
  }
  return undefined;
}

function visibleTestIds(root: ParentNode): Set<string> {
  const ids = new Set<string>();
  for (const el of root.querySelectorAll('[data-testid]')) {
    const id = el.getAttribute('data-testid');
    if (id && isVisible(el)) ids.add(id);
  }
  return ids;
}

/** Record clicks and typing as Format 1.0 steps. */
export function createHudRecorder(
  doc: Document,
  onChange?: () => void,
): HudRecorder {
  let recording = false;
  let steps: RecordedStep[] = [];
  let pending: RecordedStep[] = [];
  let beforeIds = new Set<string>();
  let suggestTimer: ReturnType<typeof setTimeout> | undefined;

  const nextId = (): string => `step-${steps.length + pending.length + 1}`;

  const catalogJson = (): string => {
    const publicSteps = steps.map((step) => {
      const params = { ...step.params };
      if (step.sensitive && typeof params.text === 'string')
        params.text = '***';
      return {
        id: step.id,
        name: step.name,
        action: step.action,
        params,
      };
    });
    return `${JSON.stringify(
      {
        fannyFlow: '1.0',
        flows: [
          {
            id: 'recorded',
            name: 'Recorded flow',
            steps: publicSteps,
          },
        ],
      },
      null,
      2,
    )}\n`;
  };

  const scheduleSuggestions = (): void => {
    if (suggestTimer) clearTimeout(suggestTimer);
    suggestTimer = setTimeout(() => {
      const appeared = [...visibleTestIds(doc)].filter(
        (id) => !beforeIds.has(id),
      );
      pending = appeared.map((identifier, index) => ({
        id: `wait-${steps.length + index + 1}`,
        name: `Wait for ${identifier}`,
        action: 'ui.waitFor',
        params: { identifier },
      }));
      onChange?.();
    }, 40);
  };

  const onClick = (event: Event): void => {
    if (!recording) return;
    const target = interactiveTarget(event);
    if (!target) return;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    const params = finderFor(target);
    if (Object.keys(params).length === 0) return;
    beforeIds = visibleTestIds(doc);
    steps.push({
      id: nextId(),
      name: `Tap ${String(params.identifier ?? params.label ?? params.text)}`,
      action: 'ui.tap',
      params,
    });
    scheduleSuggestions();
  };

  const onInput = (event: Event): void => {
    if (!recording) return;
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement)
    ) {
      return;
    }
    if (target.closest(`[${HOST_ATTR}]`)) return;
    const finder = finderFor(target);
    if (Object.keys(finder).length === 0) return;
    const sensitive = isPasswordField(target);
    const text = target.value;
    const last = steps[steps.length - 1];
    const sameField =
      last?.action === 'ui.enterText' &&
      JSON.stringify(
        Object.fromEntries(
          Object.entries(last.params).filter(([key]) => key !== 'text'),
        ),
      ) === JSON.stringify(finder);
    if (sameField && last) {
      last.params = { ...finder, text };
      last.sensitive = sensitive;
      return;
    }
    beforeIds = visibleTestIds(doc);
    steps.push({
      id: nextId(),
      name: `Type ${String(finder.identifier ?? finder.label ?? finder.text)}`,
      action: 'ui.enterText',
      params: { ...finder, text },
      sensitive,
    });
    scheduleSuggestions();
  };

  const recorder: HudRecorder = {
    get recording() {
      return recording;
    },
    start() {
      recording = true;
      steps = [];
      pending = [];
      beforeIds = visibleTestIds(doc);
    },
    stop() {
      recording = false;
    },
    steps() {
      return steps.map((step) => ({ ...step, params: { ...step.params } }));
    },
    suggestions() {
      return pending.map((step) => ({ ...step, params: { ...step.params } }));
    },
    acceptSuggestions() {
      for (const step of pending) {
        steps.push({
          ...step,
          id: `step-${steps.length + 1}`,
        });
      }
      pending = [];
    },
    catalogJson,
    destroy() {
      recording = false;
      if (suggestTimer) clearTimeout(suggestTimer);
      doc.removeEventListener('click', onClick, true);
      doc.removeEventListener('input', onInput, true);
    },
  };

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('input', onInput, true);
  return recorder;
}
