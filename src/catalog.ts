import { CatalogValidationError } from './errors.js';
import { readFormatVersion } from './format.js';
import { normalizeCatalog } from './normalize.js';
import type { CatalogIssue, FannyCatalog } from './types.js';
import { validateAgainstSchema } from './validate-schema.js';

/** Successful catalog load. */
export type LoadCatalogResult = {
  catalog: FannyCatalog;
  /** Effective `major.minor` (defaults to `1.0` when omitted). */
  version: string;
  /** Present when `fannyFlow` minor is newer than this package supports. */
  warning?: string;
};

/**
 * Validate a decoded catalog (or JSON string) against format version rules
 * and schema 1.0. Does not normalize defaults; use {@link loadCatalog} for that.
 */
export function validateCatalog(source: unknown): CatalogIssue[] {
  const issues: CatalogIssue[] = [];

  let decoded: unknown = source;
  if (typeof source === 'string') {
    try {
      decoded = JSON.parse(source) as unknown;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return [{ path: '(root)', message: `invalid JSON: ${detail}` }];
    }
  }

  if (
    decoded === null ||
    typeof decoded !== 'object' ||
    Array.isArray(decoded)
  ) {
    return [
      {
        path: '(root)',
        message: `expected an object, got ${decoded === null ? 'null' : Array.isArray(decoded) ? 'array' : typeof decoded}`,
      },
    ];
  }

  const record = decoded as Record<string, unknown>;
  const format = readFormatVersion(record);
  if (format.error) {
    issues.push({ path: 'fannyFlow', message: format.error });
    // Still collect schema issues when useful, but version errors are enough
    // to reject. Stop early so malformed versions are not drowned out.
    return issues;
  }

  issues.push(...validateAgainstSchema(record));
  return issues;
}

/**
 * Parse, version-check, schema-validate, and normalize a catalog.
 *
 * @param source JSON string or already-decoded object
 * @throws {CatalogValidationError} when the catalog is rejected
 */
export function loadCatalog(source: unknown): LoadCatalogResult {
  const issues = validateCatalog(source);
  if (issues.length > 0) {
    throw new CatalogValidationError(issues);
  }

  const decoded =
    typeof source === 'string'
      ? (JSON.parse(source) as Record<string, unknown>)
      : (source as Record<string, unknown>);

  const format = readFormatVersion(decoded);
  const catalog = normalizeCatalog(decoded, format.version);

  const result: LoadCatalogResult = {
    catalog,
    version: format.version,
  };
  if (format.warning) result.warning = format.warning;
  return result;
}
