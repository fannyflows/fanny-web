/**
 * Portable Fanny Flow Format 1.0 types.
 * Spec: https://fannyflows.dev/spec/
 */

/** JSON-compatible value. */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** Platform namespaces under `extensions` (unknown ones are ignored). */
export type FannyExtensions = Record<string, Record<string, unknown>>;

/** Finder constraints used by UI actions and `when` / `repeat`. */
export type FannyFinder = {
  text?: string;
  key?: string;
  type?: string;
  icon?: string;
  label?: string;
  identifier?: string;
  l10n?: string;
  textRegex?: string;
  checked?: boolean;
  selected?: boolean;
  [key: string]: unknown;
};

/** A `require` / `expect` assertion rule. */
export type FannyAssertion = {
  path: string;
  equals?: unknown;
  notEquals?: unknown;
  notEmpty?: boolean;
  min?: number;
  max?: number;
  contains?: string;
  oneOf?: unknown[];
  matches?: string;
  message?: string;
};

/** Step gate (`when`). */
export type FannyWhen = {
  platform?: string | string[];
  visible?: FannyFinder;
  notVisible?: FannyFinder;
  skipGroup?: boolean;
  timeoutSeconds?: number;
};

/** Repeat the step action. */
export type FannyRepeat = {
  times?: number;
  whileVisible?: FannyFinder;
  max?: number;
};

/** One step in a flow (after load defaults are applied). */
export type FannyStep = {
  id: string;
  name: string;
  action: string;
  params: Record<string, unknown>;
  extract: Record<string, string>;
  require: FannyAssertion[];
  expect: FannyAssertion[];
  continueOnFail: boolean;
  alwaysRun: boolean;
  retry: number;
  timeoutSeconds?: number;
  group?: string;
  when?: FannyWhen;
  repeat?: FannyRepeat;
  caption?: string;
  extensions?: FannyExtensions;
};

/** One flow in a catalog. */
export type FannyFlow = {
  id: string;
  name: string;
  description: string;
  domain: string;
  layer: 'ui' | 'mw';
  mutates: boolean;
  excludeFromRunAll: boolean;
  hidden: boolean;
  tags: string[];
  steps: FannyStep[];
  extensions?: FannyExtensions;
};

/** A decoded catalog of flows. */
export type FannyCatalog = {
  $schema?: string;
  fannyFlow: string;
  flows: FannyFlow[];
  extensions?: FannyExtensions;
};

/** Path-annotated validation issue. */
export type CatalogIssue = {
  path: string;
  message: string;
};
