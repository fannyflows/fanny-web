import type { CatalogIssue, FannyAssertion } from './types.js';

/** Catalog failed schema or format-version checks. */
export class CatalogValidationError extends Error {
  readonly issues: CatalogIssue[];

  constructor(issues: CatalogIssue[]) {
    const summary =
      issues.length === 1
        ? `${issues[0]!.path}: ${issues[0]!.message}`
        : `${issues.length} catalog issues (first: ${issues[0]!.path}: ${issues[0]!.message})`;
    super(summary);
    this.name = 'CatalogValidationError';
    this.issues = issues;
  }
}

/** A `$token` could not be resolved. */
export class InterpolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InterpolationError';
  }
}

/** `ui.runFlow` expansion failed (unknown id, cycle, depth, …). */
export class ExpandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExpandError';
  }
}

/** A failing `require` / `expect` rule. */
export type AssertionFailure = {
  message: string;
  rule: FannyAssertion;
};
