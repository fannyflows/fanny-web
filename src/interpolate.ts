import type { FlowRandom } from './random.js';
import {
  FlowTokenScope,
  isWholeToken,
  resolveString,
  resolveText,
  resolveToken,
  resolveValue,
  TOKEN_PATTERN,
  tokensIn,
} from './tokens.js';

/** Inputs available while resolving `$` tokens. */
export type InterpolateScope = {
  vars?: Record<string, unknown>;
  steps?: Record<string, unknown>[];
  params?: Record<string, unknown>;
  /** Millisecond stamp shared for the whole run (`$timestamp`). */
  timestamp?: string;
  random?: FlowRandom;
  /** Override "now" for `$today` (tests). */
  now?: Date;
  /** Location label in error messages, e.g. `step "open"`. */
  where?: string;
};

/**
 * Resolve `$vars`, `$steps[N]`, `$params`, `$today`, `$timestamp`, and
 * `$random.*` inside `value` (strings, nested maps, and lists).
 *
 * A string that is exactly one token keeps the value's type.
 *
 * @throws {InterpolationError} when a referenced value is missing
 */
export function interpolate(value: unknown, scope: InterpolateScope): unknown {
  const tokenScope = FlowTokenScope.all({
    params: scope.params,
    vars: scope.vars,
    steps: scope.steps,
    timestamp: scope.timestamp ?? '',
    random: scope.random,
    where: scope.where,
    now: scope.now,
  });
  return resolveValue(value, tokenScope);
}

export {
  FlowTokenScope,
  isWholeToken,
  resolveString,
  resolveText,
  resolveToken,
  resolveValue,
  TOKEN_PATTERN,
  tokensIn,
};
export type { FlowToken, FlowTokenKind, FlowTokenValue } from './tokens.js';
