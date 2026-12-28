import { FLUTTER_ONLY_FINDER_KEYS, isFlutterOnlyFinderKey } from '../web.js';

/** Thrown when a finder or action cannot run on the web DOM. */
export class UnsupportedOnWebError extends Error {
  readonly status = 'unsupported' as const;

  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedOnWebError';
  }
}

const FLUTTER_ONLY_ACTION_KEYS = [
  'key',
  'type',
  'icon',
  'withinKey',
  'withinType',
  'scopeType',
  'fromKey',
  'toKey',
  'thanKey',
  'dialogType',
  'primaryType',
  'secondaryType',
] as const;

/** Fail when params (or nested finders) use Flutter-only keys. */
export function assertPortableFinder(
  params: Record<string, unknown>,
  where: string,
): void {
  const found = collectFlutterOnlyKeys(params);
  if (found.length === 0) return;
  throw new UnsupportedOnWebError(
    `${where} is unsupported on web: Flutter-only finder ${found
      .map((k) => `"${k}"`)
      .join(', ')}`,
  );
}

function collectFlutterOnlyKeys(
  value: unknown,
  found: string[] = [],
): string[] {
  if (!value || typeof value !== 'object') return found;
  if (Array.isArray(value)) {
    for (const item of value) collectFlutterOnlyKeys(item, found);
    return found;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (
      (isFlutterOnlyFinderKey(key) ||
        (FLUTTER_ONLY_ACTION_KEYS as readonly string[]).includes(key)) &&
      obj[key] != null &&
      !found.includes(key)
    ) {
      found.push(key);
    }
  }
  for (const nested of ['below', 'above', 'leftOf', 'rightOf'] as const) {
    if (obj[nested] != null) collectFlutterOnlyKeys(obj[nested], found);
  }
  return found;
}

export { FLUTTER_ONLY_FINDER_KEYS };
