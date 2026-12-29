import { accessibleLabel, isVisible, visibleText } from '../dom/visible.js';

const MAX_ROWS = 200;

function quote(value: string): string {
  return `"${value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}"`;
}

function elementType(el: Element): string {
  const role = el.getAttribute('role');
  if (role) return role;
  return el.tagName.toLowerCase();
}

function rowFor(el: Element, testIdAttribute: string): string | undefined {
  if (!isVisible(el)) return undefined;
  if (el.closest('[data-fanny-hud]')) return undefined;

  const fields: string[] = [];
  fields.push(`type=${elementType(el)}`);

  const text = visibleText(el).trim();
  if (text) fields.push(`text=${quote(text.slice(0, 80))}`);

  const label = accessibleLabel(el).trim();
  if (label && label !== text)
    fields.push(`label=${quote(label.slice(0, 80))}`);

  const identifier = el.getAttribute(testIdAttribute);
  if (identifier) {
    fields.push(`identifier=${quote(identifier)}`);
    fields.push(
      `key=${identifier.includes(' ') ? quote(identifier) : identifier}`,
    );
  }

  if (fields.length <= 1) return undefined;
  return fields.join(' ');
}

function candidates(root: ParentNode, testIdAttribute: string): Element[] {
  const selector = [
    'button',
    'a[href]',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    `[${testIdAttribute}]`,
    'h1',
    'h2',
    'h3',
    'label',
  ].join(',');
  return [...root.querySelectorAll(selector)];
}

/** Live DOM as finder-ready outline rows (`fanny-outline/1` line format). */
export function collectOutlineLines(
  root: ParentNode = document,
  testIdAttribute = 'data-testid',
): string[] {
  const seen = new Set<Element>();
  const lines: string[] = [];
  for (const el of candidates(root, testIdAttribute)) {
    if (seen.has(el)) continue;
    seen.add(el);
    const row = rowFor(el, testIdAttribute);
    if (!row) continue;
    lines.push(row);
    if (lines.length >= MAX_ROWS) {
      lines.push(
        `… ${candidates(root, testIdAttribute).length - lines.length} more`,
      );
      break;
    }
  }
  return lines;
}
