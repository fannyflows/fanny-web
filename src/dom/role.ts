import { accessibleLabel } from './visible.js';

const IMPLICIT_INPUT_ROLES: Record<string, string> = {
  button: 'button',
  submit: 'button',
  reset: 'button',
  image: 'button',
  checkbox: 'checkbox',
  radio: 'radio',
  range: 'slider',
  number: 'spinbutton',
  search: 'searchbox',
  email: 'textbox',
  tel: 'textbox',
  text: 'textbox',
  url: 'textbox',
  password: 'textbox',
};

/** Explicit `role`, otherwise the implicit ARIA role for common HTML. */
export function ariaRole(el: Element): string | undefined {
  const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit) return explicit.toLowerCase();

  const tag = el.tagName.toLowerCase();
  if (tag === 'button') return 'button';
  if (tag === 'a' && el.hasAttribute('href')) return 'link';
  if (tag === 'textarea') return 'textbox';
  if (tag === 'select') {
    return el.hasAttribute('multiple') ||
      (el instanceof HTMLSelectElement && el.size > 1)
      ? 'listbox'
      : 'combobox';
  }
  if (tag === 'img') return 'img';
  if (tag === 'nav') return 'navigation';
  if (tag === 'main') return 'main';
  if (tag === 'header') return 'banner';
  if (tag === 'footer') return 'contentinfo';
  if (tag === 'aside') return 'complementary';
  if (tag === 'form') return 'form';
  if (tag === 'dialog') return 'dialog';
  if (/^h[1-6]$/.test(tag)) return 'heading';
  if (tag === 'ul' || tag === 'ol') return 'list';
  if (tag === 'li') return 'listitem';
  if (tag === 'table') return 'table';
  if (tag === 'input' && el instanceof HTMLInputElement) {
    return IMPLICIT_INPUT_ROLES[el.type] ?? 'textbox';
  }
  return undefined;
}

function labelledBy(el: Element): string {
  const labelledByIds = el.getAttribute('aria-labelledby');
  if (!labelledByIds) return '';
  const doc = el.ownerDocument;
  return labelledByIds
    .split(/\s+/)
    .map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
}

/**
 * Accessible name used with `extensions.web.role`.
 * Prefers ARIA naming, then native labels, then text for name-from-content roles.
 */
export function accessibleName(el: Element): string {
  const fromIds = labelledBy(el);
  if (fromIds) return fromIds;
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria;

  const native = accessibleLabel(el).trim();
  if (native) return native;

  const role = ariaRole(el);
  if (
    role === 'button' ||
    role === 'link' ||
    role === 'heading' ||
    role === 'option' ||
    role === 'tab' ||
    role === 'menuitem'
  ) {
    return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  }
  return '';
}

export function roleMatches(el: Element, role: string): boolean {
  return ariaRole(el) === role.trim().toLowerCase();
}
