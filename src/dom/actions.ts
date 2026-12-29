import type { ActionContext, ActionHandler } from '../runner/types.js';
import {
  paceDelay,
  paceTimings,
  type PaceTimings,
  type UiFlowPace,
} from '../pace.js';
import type { DomDriverOptions } from './types.js';
import {
  describeFinder,
  findElements,
  webRoleOf,
  webSelectorOf,
} from './find.js';
import { assertPortableFinder } from './unsupported.js';
import {
  PASSWORD_MASK,
  isPasswordField,
  isVisible,
  visibleText,
} from './visible.js';
import { probeVisible, waitForMatch, waitUntilGone } from './wait.js';
import { allElements } from './walk.js';

export type ActionEnv = {
  getRoot: () => ParentNode;
  testIdAttribute: string;
  pollInterval: number;
  defaultTimeout: number;
  getPace: () => UiFlowPace;
  paceTimings?: Partial<PaceTimings>;
  paceGate?: (signal: AbortSignal) => Promise<void>;
  resolveL10n?: DomDriverOptions['resolveL10n'];
  confirm?: DomDriverOptions['confirm'];
  ask?: DomDriverOptions['ask'];
  captureScreenshot?: DomDriverOptions['captureScreenshot'];
};

function timingsOf(env: ActionEnv): PaceTimings {
  const pace = env.getPace();
  // Keep Fast at zero delay; follow/demo accept test overrides.
  if (pace === 'fast') return paceTimings('fast');
  return paceTimings(pace, env.paceTimings);
}

async function ensureVisible(
  el: Element,
  env: ActionEnv,
  signal: AbortSignal,
): Promise<void> {
  const ms = timingsOf(env).ensureVisibleMs;
  if (el instanceof HTMLElement) {
    el.scrollIntoView?.({
      block: 'center',
      inline: 'nearest',
      behavior: ms > 0 ? 'smooth' : 'auto',
    });
  }
  if (ms > 0) {
    await paceDelay(ms, { signal, gate: env.paceGate });
  }
}

async function afterVisualAction(
  env: ActionEnv,
  signal: AbortSignal,
): Promise<void> {
  const dwell = timingsOf(env).actionDwellMs;
  if (dwell > 0) {
    await paceDelay(dwell, { signal, gate: env.paceGate });
  }
}

function finderCtx(env: ActionEnv, ctx: ActionContext, selector?: string) {
  return {
    root: env.getRoot(),
    testIdAttribute: env.testIdAttribute,
    resolveL10n: env.resolveL10n,
    selector,
    role: selector ? undefined : webRoleOf(ctx.step),
    pollInterval: env.pollInterval,
    defaultTimeout: env.defaultTimeout,
    signal: ctx.signal,
  };
}

function selectorFor(ctx: ActionContext): string | undefined {
  return webSelectorOf(ctx.step);
}

function ok(
  action: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { status: 'ok', action, ...extra };
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function clickElement(el: Element): void {
  if (el instanceof HTMLElement) {
    el.click();
    return;
  }
  el.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, view: window }),
  );
}

function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) descriptor.set.call(el, value);
  else el.value = value;
}

function fireInputEvents(el: Element): void {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function enterTextOn(el: Element, text: string): void {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) {
      throw new Error('Cannot enter text: the field is disabled or read-only');
    }
    el.focus();
    setNativeValue(el, text);
    fireInputEvents(el);
    return;
  }
  if (el instanceof HTMLElement && el.isContentEditable) {
    el.focus();
    el.textContent = text;
    fireInputEvents(el);
    return;
  }
  throw new Error(
    'enterText target is not an input, textarea, or contenteditable',
  );
}

function setFieldValue(el: Element, text: string): void {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) {
      throw new Error('Cannot enter text: the field is disabled or read-only');
    }
    setNativeValue(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (el instanceof HTMLElement && el.isContentEditable) {
    el.textContent = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  throw new Error(
    'enterText target is not an input, textarea, or contenteditable',
  );
}

async function enterTextPaced(
  el: Element,
  text: string,
  env: ActionEnv,
  signal: AbortSignal,
): Promise<void> {
  const interval = timingsOf(env).typeCharIntervalMs;
  if (el instanceof HTMLElement) el.focus();
  if (interval <= 0 || text.length === 0) {
    enterTextOn(el, text);
    return;
  }
  let built = '';
  for (const ch of text) {
    if (signal.aborted) {
      const err = new Error('The operation was aborted.');
      err.name = 'AbortError';
      throw err;
    }
    if (env.paceGate) await env.paceGate(signal);
    built += ch;
    setFieldValue(el, built);
    await paceDelay(interval, { signal, gate: env.paceGate });
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function collectTexts(el: Element): string[] {
  const texts: string[] = [];
  const own = visibleText(el).trim();
  if (own) texts.push(own);
  for (const child of el.querySelectorAll('*')) {
    const t = visibleText(child).trim();
    if (t && !texts.includes(t)) texts.push(t);
  }
  return texts;
}

function scrollParent(el: Element | null): Element | Window {
  let node: Element | null = el;
  while (node) {
    const style =
      typeof getComputedStyle === 'function'
        ? getComputedStyle(node)
        : undefined;
    const overflow = `${style?.overflow ?? ''} ${style?.overflowY ?? ''} ${style?.overflowX ?? ''}`;
    if (/(auto|scroll|overlay)/.test(overflow)) return node;
    node = node.parentElement;
  }
  return window;
}

function directionOf(raw: unknown): 'up' | 'down' | 'left' | 'right' {
  if (raw === 'up' || raw === 'down' || raw === 'left' || raw === 'right') {
    return raw;
  }
  return 'down';
}

function nudgeScroll(
  target: Element | Window,
  direction: 'up' | 'down' | 'left' | 'right',
): boolean {
  const delta = 240;
  const dx = direction === 'left' ? -delta : direction === 'right' ? delta : 0;
  const dy = direction === 'up' ? -delta : direction === 'down' ? delta : 0;
  if (target === window) {
    const beforeX = window.scrollX;
    const beforeY = window.scrollY;
    window.scrollBy(dx, dy);
    return window.scrollX !== beforeX || window.scrollY !== beforeY;
  }
  const el = target as Element;
  const beforeX = el.scrollLeft;
  const beforeY = el.scrollTop;
  el.scrollLeft += dx;
  el.scrollTop += dy;
  return el.scrollLeft !== beforeX || el.scrollTop !== beforeY;
}

async function waitMatch(
  params: Record<string, unknown>,
  env: ActionEnv,
  ctx: ActionContext,
  requireVisible: boolean,
) {
  assertPortableFinder(params, `Step "${ctx.step.id}"`);
  return waitForMatch(params, {
    ...finderCtx(env, ctx, selectorFor(ctx)),
    requireVisible,
  });
}

export function createDomHandlers(
  env: ActionEnv,
): Record<string, ActionHandler> {
  const tap: ActionHandler = async (params, ctx) => {
    const wait = await waitMatch(params, env, ctx, false);
    const el = wait.element;
    await ensureVisible(el, env, ctx.signal);
    const pool = findElements(params, {
      ...finderCtx(env, ctx, selectorFor(ctx)),
      requireVisible: true,
    });
    const target = pool.picked ?? el;
    clickElement(target);
    await afterVisualAction(env, ctx.signal);
    return ok('tap', {
      matched: describeFinder(params, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
    });
  };

  const doubleTap: ActionHandler = async (params, ctx) => {
    const wait = await waitMatch(params, env, ctx, true);
    await ensureVisible(wait.element, env, ctx.signal);
    clickElement(wait.element);
    clickElement(wait.element);
    wait.element.dispatchEvent(
      new MouseEvent('dblclick', {
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    );
    await afterVisualAction(env, ctx.signal);
    return ok('doubleTap', {
      matched: describeFinder(params, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
    });
  };

  const longPress: ActionHandler = async (params, ctx) => {
    const wait = await waitMatch(params, env, ctx, true);
    await ensureVisible(wait.element, env, ctx.signal);
    const holdMs =
      typeof params.holdMs === 'number' && params.holdMs >= 0
        ? params.holdMs
        : 500;
    const el = wait.element;
    el.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true }),
    );
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, holdMs);
      ctx.signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        },
        { once: true },
      );
    });
    el.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, cancelable: true }),
    );
    el.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await afterVisualAction(env, ctx.signal);
    return ok('longPress', {
      matched: describeFinder(params, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
      holdMs,
    });
  };

  const enterText: ActionHandler = async (params, ctx) => {
    const text = asString(params.text);
    if (text == null) {
      throw new Error('text is required for ui.enterText');
    }
    const finderParams = { ...params };
    delete finderParams.text;
    const wait = await waitMatch(finderParams, env, ctx, true);
    await ensureVisible(wait.element, env, ctx.signal);
    await enterTextPaced(wait.element, text, env, ctx.signal);
    await afterVisualAction(env, ctx.signal);
    const sensitive = isPasswordField(wait.element);
    return ok('enterText', {
      matched: describeFinder(finderParams, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
      text: sensitive ? PASSWORD_MASK : text,
      ...(sensitive ? { sensitive: true } : {}),
    });
  };

  const waitFor: ActionHandler = async (params, ctx) => {
    const wait = await waitMatch(params, env, ctx, params.visible === true);
    return ok('waitFor', {
      matched: describeFinder(params, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
    });
  };

  const waitGone: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    await waitUntilGone(params, finderCtx(env, ctx, selectorFor(ctx)));
    return ok('waitUntilGone', {
      matched: describeFinder(params, selectorFor(ctx)),
    });
  };

  const readText: ActionHandler = async (params, ctx) => {
    const wait = await waitMatch(params, env, ctx, false);
    const texts = collectTexts(wait.element);
    if (texts.length === 0) {
      throw new Error(
        `No text under ${describeFinder(params, selectorFor(ctx))}`,
      );
    }
    const textIndex =
      typeof params.textIndex === 'number' ? params.textIndex : 0;
    if (textIndex < 0 || textIndex >= texts.length) {
      throw new Error(
        `textIndex ${textIndex} out of range (${texts.length} texts under ${describeFinder(params, selectorFor(ctx))})`,
      );
    }
    const sensitive = isPasswordField(wait.element);
    const chosen = sensitive ? PASSWORD_MASK : texts[textIndex]!;
    return ok('readText', {
      matched: describeFinder(params, selectorFor(ctx)),
      matchedCount: wait.matchedCount,
      texts: sensitive ? texts.map(() => PASSWORD_MASK) : texts,
      text: chosen,
      hasClockTime: texts.some((t) => /\d/.test(t)),
      ...(sensitive ? { sensitive: true } : {}),
    });
  };

  const scrollUntilVisible: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    const direction = directionOf(params.direction);
    const budgetParams =
      params.timeoutSeconds != null
        ? params
        : { ...params, timeoutSeconds: 20 };
    const deadline =
      Date.now() +
      (typeof budgetParams.timeoutSeconds === 'number'
        ? budgetParams.timeoutSeconds
        : 20) *
        1000;
    const target = describeFinder(params, selectorFor(ctx));
    const ctxFind = finderCtx(env, ctx, selectorFor(ctx));

    while (true) {
      if (ctx.signal.aborted) {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        throw err;
      }
      const visible = findElements(params, {
        ...ctxFind,
        requireVisible: true,
      });
      if (visible.picked) {
        if (visible.picked instanceof HTMLElement) {
          visible.picked.scrollIntoView?.({ block: 'nearest' });
        }
        return ok('scrollUntilVisible', {
          matched: target,
          matchedCount: visible.matches.length,
        });
      }
      const exists = findElements(params, ctxFind);
      if (exists.picked instanceof HTMLElement) {
        exists.picked.scrollIntoView?.({ block: 'nearest' });
        const again = findElements(params, {
          ...ctxFind,
          requireVisible: true,
        });
        if (again.picked) {
          return ok('scrollUntilVisible', {
            matched: target,
            matchedCount: again.matches.length,
          });
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out scrolling for ${target}`);
      }
      const scroller = scrollParent(
        exists.picked ??
          (env.getRoot() instanceof Element
            ? (env.getRoot() as Element)
            : document.body),
      );
      const moved = nudgeScroll(scroller, direction);
      if (!moved && exists.matches.length === 0) {
        throw new Error(
          `scrollUntilVisible reached the end of the scrollable looking for ${target}`,
        );
      }
      await new Promise((r) => setTimeout(r, env.pollInterval));
    }
  };

  const swipe: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    const direction = directionOf(params.direction);
    const hasFinder =
      params.text != null ||
      params.label != null ||
      params.identifier != null ||
      selectorFor(ctx) != null;
    let scroller: Element | Window = window;
    if (hasFinder) {
      const wait = await waitMatch(params, env, ctx, true);
      scroller = scrollParent(wait.element);
    }
    nudgeScroll(scroller, direction);
    return ok('swipe', { direction });
  };

  const hideKeyboard: ActionHandler = async () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    return ok('hideKeyboard');
  };

  const back: ActionHandler = async () => {
    history.back();
    return ok('back');
  };

  const confirm: ActionHandler = async (params) => {
    const message = asString(params.message);
    if (!message) throw new Error('message is required for ui.confirm');
    const title = asString(params.title);
    const yes = asString(params.yes);
    const no = asString(params.no);
    let accepted: boolean;
    if (env.confirm) {
      accepted = await env.confirm({ message, title, yes, no });
    } else if (
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function'
    ) {
      accepted = window.confirm(title ? `${title}\n\n${message}` : message);
    } else {
      throw new Error('ui.confirm needs a confirm hook or window.confirm');
    }
    if (!accepted) throw new Error('Declined');
    return ok('confirm', { accepted: true });
  };

  const ask: ActionHandler = async (params) => {
    const message = asString(params.message);
    if (!message) throw new Error('message is required for ui.ask');
    const title = asString(params.title);
    const hint = asString(params.hint);
    const initial = asString(params.initial) ?? '';
    let value: string | null;
    if (env.ask) {
      value = await env.ask({ message, title, hint, initial });
    } else if (
      typeof window !== 'undefined' &&
      typeof window.prompt === 'function'
    ) {
      value = window.prompt(
        title ? `${title}\n\n${message}` : message,
        initial,
      );
    } else {
      throw new Error('ui.ask needs an ask hook or window.prompt');
    }
    if (value == null) throw new Error('Cancelled');
    return ok('ask', { value: value.trim() });
  };

  const screenshot: ActionHandler = async (params) => {
    const rawName = asString(params.name);
    if (!rawName || !rawName.trim()) {
      throw new Error('name is required for ui.screenshot');
    }
    const name = rawName.trim();
    const caption = asString(params.caption)?.trim();
    if (env.captureScreenshot) {
      const shot = await env.captureScreenshot({
        name,
        root: env.getRoot(),
      });
      return ok('screenshot', {
        name,
        bytes: shot.bytes,
        ...(caption ? { caption } : {}),
        ...(shot.dataUrl ? { dataUrl: shot.dataUrl } : {}),
      });
    }
    return {
      status: 'unsupported',
      action: 'screenshot',
      name,
      message:
        'ui.screenshot has no pixel capture on this host; pass captureScreenshot to createDomDriver',
      bytes: 0,
      ...(caption ? { caption } : {}),
    };
  };

  const auditA11y: ActionHandler = async (params) => {
    const failOnError =
      params.failOnError !== false && params.failOnIssues !== false;
    const minTarget =
      typeof params.minTargetSize === 'number' ? params.minTargetSize : 0;
    const findings: { kind: string; message: string }[] = [];
    const root = env.getRoot();
    for (const el of allElements(root)) {
      if (!isVisible(el)) continue;
      if (
        el instanceof HTMLImageElement &&
        !el.alt &&
        !el.getAttribute('aria-label')
      ) {
        findings.push({
          kind: 'missingLabel',
          message: 'Image is missing alt text',
        });
      }
      if (
        el instanceof HTMLInputElement &&
        el.type !== 'hidden' &&
        el.type !== 'submit' &&
        el.type !== 'button'
      ) {
        const labelled =
          (el.labels && el.labels.length > 0) ||
          Boolean(el.getAttribute('aria-label')) ||
          Boolean(el.getAttribute('aria-labelledby')) ||
          Boolean(el.placeholder);
        if (!labelled) {
          findings.push({
            kind: 'missingLabel',
            message: `Input${el.name ? ` "${el.name}"` : ''} has no accessible label`,
          });
        }
      }
      if (el instanceof HTMLButtonElement) {
        const name =
          el.textContent?.trim() ||
          el.getAttribute('aria-label') ||
          el.getAttribute('title');
        if (!name) {
          findings.push({
            kind: 'missingLabel',
            message: 'Button has no accessible name',
          });
        }
      }
      if (minTarget > 0 && el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect();
        if (
          el.matches('button, a, input, select, textarea, [role="button"]') &&
          (rect.width < minTarget || rect.height < minTarget) &&
          (rect.width > 0 || rect.height > 0)
        ) {
          findings.push({
            kind: 'smallTarget',
            message: `Touch target is smaller than ${minTarget}px`,
          });
        }
      }
    }
    const payload = {
      status: findings.length && failOnError ? 'failed' : 'ok',
      action: 'auditA11y',
      findings,
      issueCount: findings.length,
      contrastChecked: false,
      contrastSkippedReason: 'No pixel capture available',
    };
    if (failOnError && findings.length > 0) {
      const lines = findings
        .map((f) => `  - [${f.kind}] ${f.message}`)
        .join('\n');
      throw new Error(
        `ui.auditA11y found ${findings.length} issue(s):\n${lines}`,
      );
    }
    return payload;
  };

  async function findByKey(
    key: string,
    ctx: ActionContext,
    timeoutSeconds?: number,
  ) {
    return waitMatch(
      {
        key,
        ...(timeoutSeconds != null ? { timeoutSeconds } : {}),
      },
      env,
      ctx,
      true,
    );
  }

  const selectOption: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    const text = asString(params.text);
    if (!text) throw new Error('text is required for ui.selectOption');
    const finderParams = { ...params };
    delete finderParams.text;
    const wait = await waitMatch(finderParams, env, ctx, true);
    const el = wait.element;
    const select =
      el instanceof HTMLSelectElement ? el : el.querySelector('select');
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error(
        `ui.selectOption needs a <select> at ${describeFinder(params, selectorFor(ctx))}`,
      );
    }
    const option = [...select.options].find(
      (item) =>
        item.textContent?.trim() === text ||
        item.value === text ||
        item.label === text,
    );
    if (!option) {
      throw new Error(`No option "${text}" in ${describeFinder(params)}`);
    }
    select.value = option.value;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await afterVisualAction(env, ctx.signal);
    return ok('selectOption', { text, value: option.value });
  };

  const confirmDialog: ActionHandler = async (params, ctx) => {
    const button =
      asString(params.button) === 'secondary' ? 'secondary' : 'primary';
    const timeout =
      typeof params.timeoutSeconds === 'number' ? params.timeoutSeconds : 15;
    const deadline = Date.now() + timeout * 1000;
    let dialog: Element | undefined;
    while (!dialog) {
      if (ctx.signal.aborted) {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        throw err;
      }
      dialog = [...document.querySelectorAll('[role="dialog"]')].find((el) =>
        isVisible(el),
      );
      if (dialog) break;
      if (Date.now() >= deadline) {
        throw new Error('Timed out waiting for a dialog');
      }
      await new Promise((r) => setTimeout(r, env.pollInterval));
    }
    const named = dialog.querySelector(`[data-dialog-button="${button}"]`);
    const buttons = [...dialog.querySelectorAll('button')];
    const fallback =
      button === 'secondary' ? buttons[0] : buttons[buttons.length - 1];
    const target = named ?? fallback;
    if (!target) throw new Error(`Dialog has no ${button} button`);
    clickElement(target);
    await afterVisualAction(env, ctx.signal);
    return ok('confirmDialog', { button });
  };

  const drag: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    const fromKey = asString(params.fromKey) ?? asString(params.key);
    const toKey = asString(params.toKey);
    if (!fromKey || !toKey) {
      throw new Error('fromKey and toKey are required for ui.drag');
    }
    const timeout =
      typeof params.timeoutSeconds === 'number'
        ? params.timeoutSeconds
        : undefined;
    const from = await findByKey(fromKey, ctx, timeout);
    const to = await findByKey(toKey, ctx, timeout);
    await ensureVisible(from.element, env, ctx.signal);
    await ensureVisible(to.element, env, ctx.signal);
    const holdMs =
      typeof params.holdMs === 'number' && params.holdMs >= 0
        ? params.holdMs
        : 250;
    const fromRect = from.element.getBoundingClientRect();
    const toRect = to.element.getBoundingClientRect();
    const start = {
      clientX: fromRect.left + fromRect.width / 2,
      clientY: fromRect.top + fromRect.height / 2,
    };
    const end = {
      clientX: toRect.left + toRect.width / 2,
      clientY: toRect.top + toRect.height / 2,
    };
    from.element.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        ...start,
      }),
    );
    if (holdMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, holdMs);
        ctx.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            const err = new Error('The operation was aborted.');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true },
        );
      });
    }
    to.element.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        ...end,
      }),
    );
    to.element.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        ...end,
      }),
    );
    const dragEvent = (type: string, target: Element) => {
      target.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true }),
      );
    };
    try {
      dragEvent('dragstart', from.element);
      dragEvent('dragover', to.element);
      dragEvent('drop', to.element);
    } catch {
      // jsdom may not implement DragEvent; pointer events already fired.
    }
    await afterVisualAction(env, ctx.signal);
    return ok('drag', { fromKey, toKey, holdMs });
  };

  const assertAbove: ActionHandler = async (params, ctx) => {
    assertPortableFinder(params, `Step "${ctx.step.id}"`);
    const key = asString(params.key) ?? asString(params.identifier);
    const thanKey = asString(params.thanKey);
    if (!key || !thanKey) {
      throw new Error('key and thanKey are required for ui.assertAbove');
    }
    const timeout =
      typeof params.timeoutSeconds === 'number'
        ? params.timeoutSeconds
        : undefined;
    const above = await findByKey(key, ctx, timeout);
    const below = await findByKey(thanKey, ctx, timeout);
    const top = above.element.getBoundingClientRect();
    const bottom = below.element.getBoundingClientRect();
    if (top.bottom > bottom.top + 0.5) {
      throw new Error(
        `"${key}" is not above "${thanKey}" (bottom ${top.bottom} > top ${bottom.top})`,
      );
    }
    return ok('assertAbove', { key, thanKey });
  };

  const auditScreen: ActionHandler = async (params) => {
    const failOnError = params.failOnError !== false;
    const findings: string[] = [];
    const root = env.getRoot();
    const docEl =
      root instanceof Document
        ? root.documentElement
        : document.documentElement;
    if (docEl && docEl.scrollWidth > docEl.clientWidth + 2) {
      findings.push('Document overflows horizontally');
    }
    for (const el of allElements(root)) {
      if (!isVisible(el)) continue;
      if (!(el instanceof HTMLElement)) continue;
      const style =
        typeof getComputedStyle === 'function'
          ? getComputedStyle(el)
          : undefined;
      const overflowX = style?.overflowX ?? '';
      if (
        el.scrollWidth > el.clientWidth + 2 &&
        (overflowX === 'visible' || overflowX === '')
      ) {
        findings.push(
          `${el.getAttribute('data-testid') ?? el.tagName.toLowerCase()} overflows horizontally`,
        );
      }
    }
    const overflowCount = findings.length;
    const payload = {
      status: overflowCount && failOnError ? 'failed' : 'ok',
      action: 'auditScreen',
      overflowCount,
      findings,
    };
    if (failOnError && overflowCount > 0) {
      throw new Error(
        `ui.auditScreen found ${overflowCount} overflow(s):\n${findings
          .map((line) => `  - ${line}`)
          .join('\n')}`,
      );
    }
    return payload;
  };

  return {
    'ui.tap': tap,
    'ui.doubleTap': doubleTap,
    'ui.longPress': longPress,
    'ui.enterText': enterText,
    'ui.waitFor': waitFor,
    'ui.waitUntilGone': waitGone,
    'ui.readText': readText,
    'ui.scrollUntilVisible': scrollUntilVisible,
    'ui.swipe': swipe,
    'ui.hideKeyboard': hideKeyboard,
    'ui.back': back,
    'ui.confirm': confirm,
    'ui.ask': ask,
    'ui.screenshot': screenshot,
    'ui.auditA11y': auditA11y,
    'ui.selectOption': selectOption,
    'ui.confirmDialog': confirmDialog,
    'ui.drag': drag,
    'ui.assertAbove': assertAbove,
    'ui.auditScreen': auditScreen,
  };
}

export async function probeFinder(
  env: ActionEnv,
  finder: Record<string, unknown>,
  expectVisible: boolean,
  timeoutSeconds: number,
  signal?: AbortSignal,
  selector?: string,
): Promise<boolean> {
  return probeVisible(
    finder,
    {
      root: env.getRoot(),
      testIdAttribute: env.testIdAttribute,
      resolveL10n: env.resolveL10n,
      selector,
      pollInterval: env.pollInterval,
      defaultTimeout: env.defaultTimeout,
      signal,
    },
    expectVisible,
    timeoutSeconds,
  );
}
