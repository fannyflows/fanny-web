function computed(el: Element): CSSStyleDeclaration | undefined {
  if (typeof getComputedStyle !== 'function') return undefined;
  try {
    return getComputedStyle(el);
  } catch {
    return undefined;
  }
}

function layoutEnginePresent(): boolean {
  if (typeof document === 'undefined') return false;
  const body = document.body;
  if (!body) return false;
  const rect = body.getBoundingClientRect();
  // jsdom reports a non-zero window size but zero layout boxes.
  return rect.width > 0 || rect.height > 0;
}

/** True when the element is not hidden by CSS, attributes, or (when laid out) a zero box. */
export function isVisible(el: Element): boolean {
  if (!(el instanceof Element)) return false;
  if (!el.isConnected && el.ownerDocument) {
    // Detached nodes are not on screen.
    if (!el.ownerDocument.contains(el) && !isInOpenShadow(el)) return false;
  }

  let node: Element | null = el;
  while (node) {
    if (node instanceof HTMLElement && node.hidden) return false;
    if (node.getAttribute('aria-hidden') === 'true') return false;
    if (node instanceof HTMLInputElement && node.type === 'hidden')
      return false;
    const style = computed(node);
    if (style) {
      if (style.display === 'none') return false;
      if (style.visibility === 'hidden' || style.visibility === 'collapse') {
        return false;
      }
      if (style.opacity === '0') return false;
    }
    const parent: Element | null = node.parentElement;
    if (parent) {
      node = parent;
      continue;
    }
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? (root.host as Element) : null;
  }

  if (!layoutEnginePresent()) return true;

  const rect = el.getBoundingClientRect();
  // Minimum visible: rendered with a non-zero box.
  if (rect.width <= 0 || rect.height <= 0) return false;
  return true;
}

function isInOpenShadow(el: Element): boolean {
  const root = el.getRootNode();
  return root instanceof ShadowRoot;
}

/** True when the control accepts input. */
export function isEnabled(el: Element): boolean {
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  if (el instanceof HTMLInputElement && el.disabled) return false;
  if (el instanceof HTMLSelectElement && el.disabled) return false;
  if (el instanceof HTMLTextAreaElement && el.disabled) return false;
  if (el instanceof HTMLOptionElement && el.disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  if (el instanceof HTMLElement && el.closest('[aria-disabled="true"]')) {
    return false;
  }
  return true;
}

/** Accessible name used by the `label` finder. */
export function accessibleLabel(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria && aria.trim()) return aria;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const doc = el.ownerDocument;
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
      .filter(Boolean);
    if (parts.length) return parts.join(' ');
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.labels && el.labels.length > 0) {
      return [...el.labels].map((l) => l.textContent?.trim() ?? '').join(' ');
    }
    if (el.placeholder) return el.placeholder;
  }
  const title = el.getAttribute('title');
  if (title && title.trim()) return title;
  if (el instanceof HTMLImageElement && el.alt) return el.alt;
  return '';
}

/** Visible text of `el` (form controls use value / placeholder). */
export function visibleText(el: Element): string {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'password')
      return el.value ? '•'.repeat(el.value.length) : '';
    if (el.type === 'checkbox' || el.type === 'radio') {
      return accessibleLabel(el) || el.value;
    }
    return el.value || el.placeholder || '';
  }
  if (el instanceof HTMLTextAreaElement) {
    return el.value || el.placeholder || '';
  }
  if (el instanceof HTMLSelectElement) {
    return el.selectedOptions[0]?.textContent?.trim() ?? '';
  }
  const html = el as HTMLElement;
  if (typeof html.innerText === 'string' && html.innerText.length > 0) {
    return html.innerText;
  }
  return el.textContent ?? '';
}

export function isPasswordField(el: Element): boolean {
  if (el instanceof HTMLInputElement && el.type === 'password') return true;
  const auto = el.getAttribute('autocomplete') ?? '';
  return /password/i.test(auto);
}

export const PASSWORD_MASK = '***';
