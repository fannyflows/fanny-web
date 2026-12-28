/**
 * Web runtime mapping for Fanny Flow Format 1.0.
 * Spec: https://fannyflows.dev/spec/ (Web runtime mapping)
 *
 * Constants and types only — the DOM driver lands in a later release.
 */

/** Default HTML attribute matched by the portable `identifier` finder. */
export const DEFAULT_TEST_ID_ATTRIBUTE = 'data-testid' as const;

/**
 * Finder param keys that need Flutter widgets / ValueKeys and report
 * `"unsupported"` on web.
 */
export const FLUTTER_ONLY_FINDER_KEYS = [
  'key',
  'type',
  'icon',
  'withinKey',
  'withinType',
  'scopeType',
] as const;

export type FlutterOnlyFinderKey = (typeof FLUTTER_ONLY_FINDER_KEYS)[number];

/** Host-configurable web finder options. */
export type WebFinderConfig = {
  /**
   * Attribute used for `identifier` matches.
   * Default: {@link DEFAULT_TEST_ID_ATTRIBUTE} (`data-testid`).
   */
  testIdAttribute: string;
};

/** Default web finder configuration. */
export const DEFAULT_WEB_FINDER_CONFIG: WebFinderConfig = {
  testIdAttribute: DEFAULT_TEST_ID_ATTRIBUTE,
};

/** Portable action ids with a defined web mapping. */
export const WEB_MAPPED_ACTIONS = {
  hideKeyboard: 'ui.hideKeyboard',
  back: 'ui.back',
} as const;

/**
 * Documented web behaviour for format 1.0 (for hosts wiring a DOM driver).
 *
 * - `identifier` → attribute named by {@link WebFinderConfig.testIdAttribute}
 * - `extensions.web.selector` → CSS selector; when present, preferred on web
 * - `ui.hideKeyboard` → `blur()` the active element
 * - `ui.back` → `history.back()`
 * - Flutter-only finders → status `"unsupported"`
 */
export const WEB_RUNTIME_MAPPING = {
  identifierAttribute: DEFAULT_TEST_ID_ATTRIBUTE,
  selectorExtensionPath: 'extensions.web.selector',
  hideKeyboard: 'blur active element',
  back: 'history.back()',
  flutterOnlyStatus: 'unsupported',
} as const;

/** True when `key` is a Flutter-only finder constraint. */
export function isFlutterOnlyFinderKey(
  key: string,
): key is FlutterOnlyFinderKey {
  return (FLUTTER_ONLY_FINDER_KEYS as readonly string[]).includes(key);
}
