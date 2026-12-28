/** Walk `root` and every open shadow tree, depth-first. */
export function walkElements(
  root: ParentNode,
  visit: (el: Element) => void,
): void {
  const start =
    root instanceof Element ||
    root instanceof Document ||
    root instanceof DocumentFragment
      ? root
      : null;
  if (!start) return;

  const roots: ParentNode[] = [start];
  if (start instanceof Element) {
    visit(start);
    if (start.shadowRoot) roots.push(start.shadowRoot);
  }

  while (roots.length > 0) {
    const current = roots.pop()!;
    const children = current.querySelectorAll('*');
    for (const el of children) {
      visit(el);
      if (el.shadowRoot) roots.push(el.shadowRoot);
    }
  }
}

/** Every element under `root`, including open shadow trees. */
export function allElements(root: ParentNode): Element[] {
  const out: Element[] = [];
  walkElements(root, (el) => out.push(el));
  return out;
}

/** `querySelectorAll` across the root and open shadow trees. */
export function queryAllDeep(root: ParentNode, selector: string): Element[] {
  const matches: Element[] = [];
  const seen = new Set<Element>();

  const consider = (scope: ParentNode) => {
    let list: NodeListOf<Element>;
    try {
      list = scope.querySelectorAll(selector);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid CSS selector "${selector}": ${message}`);
    }
    for (const el of list) {
      if (!seen.has(el)) {
        seen.add(el);
        matches.push(el);
      }
    }
  };

  if (root instanceof Element) {
    try {
      if (root.matches(selector)) {
        seen.add(root);
        matches.push(root);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid CSS selector "${selector}": ${message}`);
    }
    if (root.shadowRoot) consider(root.shadowRoot);
  }
  consider(root);
  walkElements(root, (el) => {
    if (el.shadowRoot) consider(el.shadowRoot);
  });
  return matches;
}

export function cssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
}
