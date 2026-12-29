import { DEFAULT_TEST_ID_ATTRIBUTE } from '../web.js';
import { accessibleName, roleMatches } from './role.js';
import { assertPortableFinder } from './unsupported.js';
import {
  accessibleLabel,
  isEnabled,
  isVisible,
  visibleText,
} from './visible.js';
import { allElements, queryAllDeep } from './walk.js';

export type FindOptions = {
  root: ParentNode;
  testIdAttribute?: string;
  resolveL10n?: (key: string) => string | undefined;
  /** CSS selector from `extensions.web.selector`; wins over other finders. */
  selector?: string;
  /** ARIA role from `extensions.web.role`. Ignored when `selector` is set. */
  role?: string;
  /** When true, drop matches that are not visible. */
  requireVisible?: boolean;
};

export type FindResult = {
  matches: Element[];
  picked: Element | undefined;
};

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
}

function asBool(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function textMatches(
  haystack: string,
  needle: string,
  exact: boolean,
  ignoreCase: boolean,
): boolean {
  const left = ignoreCase ? haystack.toLowerCase() : haystack;
  const right = ignoreCase ? needle.toLowerCase() : needle;
  const a = exact ? left.trim() : left;
  const b = exact ? right.trim() : right;
  return exact ? a === b : a.includes(b);
}

function compileRegex(pattern: string, ignoreCase: boolean): RegExp {
  try {
    return new RegExp(pattern, ignoreCase ? 'i' : '');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid textRegex "${pattern}": ${message}`);
  }
}

function checkedState(el: Element): boolean | undefined {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked;
  }
  const aria = el.getAttribute('aria-checked');
  if (aria === 'true') return true;
  if (aria === 'false') return false;
  return undefined;
}

function selectedState(el: Element): boolean | undefined {
  if (el instanceof HTMLOptionElement) return el.selected;
  const aria = el.getAttribute('aria-selected');
  if (aria === 'true') return true;
  if (aria === 'false') return false;
  const pressed = el.getAttribute('aria-pressed');
  if (pressed === 'true') return true;
  if (pressed === 'false') return false;
  if (el instanceof HTMLElement && el.getAttribute('aria-current')) {
    return el.getAttribute('aria-current') !== 'false';
  }
  return undefined;
}

function rectOf(el: Element): DOMRect {
  return el.getBoundingClientRect();
}

function isBelow(el: Element, anchor: Element): boolean {
  return rectOf(el).top >= rectOf(anchor).bottom - 0.5;
}
function isAbove(el: Element, anchor: Element): boolean {
  return rectOf(el).bottom <= rectOf(anchor).top + 0.5;
}
function isLeftOf(el: Element, anchor: Element): boolean {
  return rectOf(el).right <= rectOf(anchor).left + 0.5;
}
function isRightOf(el: Element, anchor: Element): boolean {
  return rectOf(el).left >= rectOf(anchor).right - 0.5;
}

function keepDeepest(matches: Element[]): Element[] {
  return matches.filter(
    (el) => !matches.some((other) => other !== el && el.contains(other)),
  );
}

function identifierOf(params: Record<string, unknown>): string | undefined {
  return asString(params.identifier) ?? asString(params.key);
}

function iconMatches(el: Element, icon: string): boolean {
  if (el.getAttribute('data-icon') === icon) return true;
  return Boolean(el.querySelector(`[data-icon="${cssEscape(icon)}"]`));
}

function cssEscape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function hasFinderConstraint(params: Record<string, unknown>): boolean {
  return (
    params.text != null ||
    params.textRegex != null ||
    params.label != null ||
    params.identifier != null ||
    params.key != null ||
    params.icon != null ||
    params.withinKey != null ||
    params.l10n != null ||
    params.checked != null ||
    params.selected != null ||
    params.below != null ||
    params.above != null ||
    params.leftOf != null ||
    params.rightOf != null
  );
}

function elementMatches(
  el: Element,
  params: Record<string, unknown>,
  options: FindOptions,
  regex: RegExp | undefined,
  textNeedle: string | undefined,
): boolean {
  const ignoreCase = params.ignoreCase === true;
  const exact = params.exactText === true;

  if (textNeedle != null) {
    if (!textMatches(visibleText(el), textNeedle, exact, ignoreCase)) {
      return false;
    }
  }
  if (regex) {
    const hay = `${visibleText(el)}\n${accessibleLabel(el)}`;
    if (!regex.test(hay)) return false;
  }
  const label = asString(params.label);
  if (label != null) {
    const name =
      options.role && !options.selector
        ? accessibleName(el)
        : accessibleLabel(el);
    if (!textMatches(name, label, exact, ignoreCase)) {
      return false;
    }
  }
  if (options.role && !options.selector && !roleMatches(el, options.role)) {
    return false;
  }
  const identifier = identifierOf(params);
  if (identifier != null) {
    const attr = options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE;
    if (el.getAttribute(attr) !== identifier) return false;
  }
  const icon = asString(params.icon);
  if (icon != null && !iconMatches(el, icon)) return false;
  const checked = asBool(params.checked);
  if (checked != null) {
    if (checkedState(el) !== checked) return false;
  }
  const selected = asBool(params.selected);
  if (selected != null) {
    if (selectedState(el) !== selected) return false;
  }
  return true;
}

function applySpatial(
  matches: Element[],
  params: Record<string, unknown>,
  options: FindOptions,
): Element[] {
  const rel = (
    key: 'below' | 'above' | 'leftOf' | 'rightOf',
    pred: (el: Element, anchor: Element) => boolean,
  ): void => {
    const nested = params[key];
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return;
    const anchors = findElements(nested as Record<string, unknown>, {
      ...options,
      requireVisible: false,
    }).matches;
    const anchor = anchors[0];
    if (!anchor) {
      matches = [];
      return;
    }
    matches = matches.filter((el) => pred(el, anchor));
  };
  rel('below', isBelow);
  rel('above', isAbove);
  rel('leftOf', isLeftOf);
  rel('rightOf', isRightOf);
  return matches;
}

/** Resolve finder params to matching elements (AND of listed constraints). */
export function findElements(
  rawParams: Record<string, unknown>,
  options: FindOptions,
): FindResult {
  assertPortableFinder(rawParams, 'Finder');

  let params = { ...rawParams };
  if (typeof params.l10n === 'string' && params.l10n) {
    if (!options.resolveL10n) {
      throw new Error(
        `Finder l10n="${params.l10n}" needs resolveL10n on the DOM driver`,
      );
    }
    const resolved = options.resolveL10n(params.l10n);
    if (resolved == null) {
      throw new Error(`No translation for l10n="${params.l10n}"`);
    }
    params = { ...params, text: resolved };
  }

  let matches: Element[] = [];

  if (options.selector) {
    matches = queryAllDeep(options.root, options.selector);
  } else if (
    hasFinderConstraint(params) ||
    params.enabled === true ||
    Boolean(options.role)
  ) {
    const identifier = identifierOf(params);
    const attr = options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE;
    const withinKey = asString(params.withinKey);
    let root: ParentNode = options.root;
    if (withinKey) {
      const scope = queryAllDeep(
        options.root,
        attributeSelector(attr, withinKey),
      )[0];
      if (!scope) {
        return { matches: [], picked: undefined };
      }
      root = scope;
    }
    const pool =
      identifier != null
        ? queryAllDeep(root, attributeSelector(attr, identifier))
        : allElements(root);

    const textNeedle = asString(params.text);
    const pattern = asString(params.textRegex);
    const regex = pattern
      ? compileRegex(pattern, params.ignoreCase === true)
      : undefined;

    matches = pool.filter((el) =>
      elementMatches(el, params, options, regex, textNeedle),
    );
    matches = keepDeepest(matches);
    matches = applySpatial(matches, params, options);
  }

  const requireVisible =
    options.requireVisible === true || params.visible === true;
  if (requireVisible) {
    matches = matches.filter(isVisible);
  }
  if (params.enabled === true) {
    matches = matches.filter(isEnabled);
  }

  if (params.unique === true && matches.length > 1) {
    throw new Error(
      `Finder unique=true matched ${matches.length} elements (${describeFinder(params, options.selector, options.role)})`,
    );
  }

  const index = asNumber(params.index);
  let picked: Element | undefined;
  if (index != null) {
    picked = matches[index];
  } else {
    picked = matches[0];
  }

  return { matches, picked };
}

function attributeSelector(attr: string, value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `[${attr}="${escaped}"]`;
}

export function describeFinder(
  params: Record<string, unknown>,
  selector?: string,
  role?: string,
): string {
  const parts: string[] = [];
  if (selector) parts.push(`selector=${selector}`);
  else if (role) parts.push(`role=${role}`);
  if (params.identifier != null) parts.push(`identifier=${params.identifier}`);
  if (params.key != null) parts.push(`key=${params.key}`);
  if (params.withinKey != null) parts.push(`withinKey=${params.withinKey}`);
  if (params.icon != null) parts.push(`icon=${params.icon}`);
  if (params.text != null) parts.push(`text=${params.text}`);
  if (params.label != null) parts.push(`label=${params.label}`);
  if (params.l10n != null) parts.push(`l10n=${params.l10n}`);
  if (params.textRegex != null) parts.push(`textRegex=${params.textRegex}`);
  if (params.exactText === true) parts.push('exactText=true');
  if (params.visible === true) parts.push('visible=true');
  if (params.enabled === true) parts.push('enabled=true');
  return parts.join(', ') || '(empty finder)';
}

export function webSelectorOf(step: {
  extensions?: { web?: Record<string, unknown> };
}): string | undefined {
  const selector = step.extensions?.web?.selector;
  return typeof selector === 'string' && selector.trim() ? selector : undefined;
}

export function webRoleOf(step: {
  extensions?: { web?: Record<string, unknown> };
}): string | undefined {
  const role = step.extensions?.web?.role;
  return typeof role === 'string' && role.trim() ? role.trim() : undefined;
}
