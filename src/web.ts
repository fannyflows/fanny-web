/**
 * Web runtime mapping for Fanny Flow Format 1.0.
 * Spec: https://fannyflows.dev/spec/ (Web runtime mapping)
 *
 * Constants used by the DOM driver (`createDomDriver`).
 */

/** Default HTML attribute matched by the portable `identifier` finder. */
export const DEFAULT_TEST_ID_ATTRIBUTE = 'data-testid' as const;

/**
 * Finder param keys that need Flutter widget types and report
 * `"unsupported"` on web.
 *
 * `key`, `withinKey`, and `icon` map onto host attributes (see
 * {@link WEB_RUNTIME_MAPPING}) so catalogs written against Flutter
 * ValueKeys can run unchanged.
 */
export const FLUTTER_ONLY_FINDER_KEYS = [
  'type',
  'withinType',
  'scopeType',
] as const;

export type FlutterOnlyFinderKey = (typeof FLUTTER_ONLY_FINDER_KEYS)[number];

/** Host-configurable web finder options. */
export type WebFinderConfig = {
  /**
   * Attribute used for `identifier` and Flutter `key` matches.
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
 * - `identifier` / `key` → attribute named by {@link WebFinderConfig.testIdAttribute}
 * - `withinKey` → descendants of that test id
 * - `icon` → `data-icon`
 * - `extensions.web.selector` → CSS selector; when present, preferred on web
 * - `ui.hideKeyboard` → `blur()` the active element
 * - `ui.back` → `history.back()`
 * - Flutter-only finders (`type`, `withinType`, `scopeType`) → status `"unsupported"`
 */
export const WEB_RUNTIME_MAPPING = {
  identifierAttribute: DEFAULT_TEST_ID_ATTRIBUTE,
  keyAttribute: DEFAULT_TEST_ID_ATTRIBUTE,
  iconAttribute: 'data-icon',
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
