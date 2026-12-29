/**
 * Turn a Format 1.0 flow into a Playwright test file.
 * Actions and finders that Playwright cannot express become TODO comments.
 */
import type { FannyFlow, FannyStep } from './types.js';
import { FLUTTER_ONLY_FINDER_KEYS } from './web.js';

export type PlaywrightExportOptions = {
  /** Attribute used for `identifier`. Default `data-testid`. */
  testIdAttribute?: string;
};

const TODO_ACTIONS = new Set([
  'ui.longPress',
  'ui.swipe',
  'ui.scrollUntilVisible',
  'ui.confirm',
  'ui.ask',
  'ui.screenshot',
  'ui.auditA11y',
  'ui.selectOption',
  'ui.confirmDialog',
  'ui.drag',
  'ui.assertAbove',
  'ui.auditScreen',
  'ui.runFlow',
]);

function quote(value: string): string {
  return JSON.stringify(value);
}

function hasInterpolation(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('$');
  if (Array.isArray(value)) return value.some(hasInterpolation);
  if (value && typeof value === 'object') {
    return Object.values(value).some(hasInterpolation);
  }
  return false;
}

function selectorOf(step: FannyStep): string | undefined {
  const web = step.extensions?.web;
  const selector = web?.selector;
  return typeof selector === 'string' && selector.trim() ? selector : undefined;
}

function flutterFinder(step: FannyStep): string | undefined {
  for (const key of FLUTTER_ONLY_FINDER_KEYS) {
    if (step.params[key] != null) return key;
  }
  return undefined;
}

function locatorExpr(
  step: FannyStep,
  testIdAttribute: string,
): string | undefined {
  const selector = selectorOf(step);
  if (selector) return `page.locator(${quote(selector)})`;

  const identifier = step.params.identifier ?? step.params.key;
  const label = step.params.label;
  const text = step.params.text;
  const parts: string[] = [];

  if (typeof identifier === 'string' && identifier) {
    if (testIdAttribute === 'data-testid') {
      parts.push(`page.getByTestId(${quote(identifier)})`);
    } else {
      parts.push(
        `page.locator(${quote(`[${testIdAttribute}=${JSON.stringify(identifier)}]`)})`,
      );
    }
  }
  if (typeof label === 'string' && label) {
    parts.push(`page.getByLabel(${quote(label)})`);
  }
  // enterText uses params.text as the value to type, not as a finder.
  if (
    step.action !== 'ui.enterText' &&
    typeof text === 'string' &&
    text &&
    parts.length === 0
  ) {
    parts.push(`page.getByText(${quote(text)})`);
  }

  if (parts.length === 0) return undefined;
  if (parts.length === 1) return parts[0];
  return parts.reduce((left, right) => `${left}.and(${right})`);
}

function stepNotes(step: FannyStep): string[] {
  const notes: string[] = [];
  if (step.when) notes.push('when gate is not translated');
  if (step.require.length) notes.push('require is not translated');
  if (step.expect.length) notes.push('expect is not translated');
  if (Object.keys(step.extract).length) notes.push('extract is not translated');
  if (step.repeat) notes.push('repeat is not translated');
  if (step.retry) notes.push('retry is not translated');
  if (step.continueOnFail) notes.push('continueOnFail is not translated');
  if (step.alwaysRun) notes.push('alwaysRun is not translated');
  if (hasInterpolation(step.params)) {
    notes.push('interpolated params are left as catalog text');
  }
  return notes;
}

function actionLines(step: FannyStep, testIdAttribute: string): string[] {
  const flutter = flutterFinder(step);
  if (flutter) {
    return [
      `  // TODO: ${step.name}: finder "${flutter}" is not available in Playwright export`,
    ];
  }

  if (TODO_ACTIONS.has(step.action) || !step.action.startsWith('ui.')) {
    return [
      `  // TODO: ${step.name}: ${step.action} is not translated to Playwright`,
    ];
  }

  if (step.action === 'ui.hideKeyboard') {
    return [
      `  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());`,
    ];
  }
  if (step.action === 'ui.back') {
    return ['  await page.goBack();'];
  }

  const locator = locatorExpr(step, testIdAttribute);
  if (!locator) {
    return [
      `  // TODO: ${step.name}: ${step.action} needs a selector, identifier, label, or text`,
    ];
  }

  switch (step.action) {
    case 'ui.tap':
      return [`  await ${locator}.click();`];
    case 'ui.doubleTap':
      return [`  await ${locator}.dblclick();`];
    case 'ui.enterText': {
      const text = step.params.text;
      if (typeof text !== 'string') {
        return [`  // TODO: ${step.name}: ui.enterText needs params.text`];
      }
      return [`  await ${locator}.fill(${quote(text)});`];
    }
    case 'ui.waitFor':
      return [`  await expect(${locator}).toBeVisible();`];
    case 'ui.waitUntilGone':
      return [`  await expect(${locator}).toBeHidden();`];
    case 'ui.readText':
      return [
        `  await expect(${locator}).toBeVisible();`,
        `  // TODO: ${step.name}: ui.readText result is not captured`,
      ];
    default:
      return [
        `  // TODO: ${step.name}: ${step.action} is not translated to Playwright`,
      ];
  }
}

/** Playwright test source for one Format 1.0 flow. */
export function exportToPlaywright(
  flow: FannyFlow,
  options: PlaywrightExportOptions = {},
): string {
  const testIdAttribute = options.testIdAttribute ?? 'data-testid';
  const lines = [
    "import { expect, test } from '@playwright/test';",
    '',
    `test(${quote(flow.name || flow.id)}, async ({ page }) => {`,
    '  // TODO: open the page under test before these steps.',
  ];

  for (const step of flow.steps) {
    lines.push(`  // ${step.name} (${step.action})`);
    for (const note of stepNotes(step)) {
      lines.push(`  // TODO: ${step.name}: ${note}`);
    }
    lines.push(...actionLines(step, testIdAttribute));
  }

  lines.push('});', '');
  return lines.join('\n');
}
