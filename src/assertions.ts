import type { AssertionFailure } from './errors.js';
import { resolvePath } from './path.js';
import {
  FlowTokenScope,
  resolveToken,
  type FlowTokenScope as TokenScope,
} from './tokens.js';
import type { FannyAssertion } from './types.js';

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a as object);
    const bKeys = Object.keys(b as object);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((key) =>
      deepEqual(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      ),
    );
  }
  return false;
}

/**
 * `notEmpty: true` — fails for null/missing, whitespace-only strings (after
 * trim), and empty arrays/objects; passes for numbers and booleans.
 */
function isPresent(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  // numbers and booleans (including 0 and false)
  return true;
}

function asNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const compiled = new Map<string, RegExp | null>();

function compile(pattern: string): RegExp | null {
  if (compiled.has(pattern)) return compiled.get(pattern)!;
  try {
    const re = new RegExp(pattern);
    compiled.set(pattern, re);
    return re;
  } catch {
    compiled.set(pattern, null);
    return null;
  }
}

function evaluateRule(
  rule: FannyAssertion,
  value: unknown,
): AssertionFailure | null {
  if (
    Object.prototype.hasOwnProperty.call(rule, 'equals') &&
    !deepEqual(value, rule.equals)
  ) {
    return {
      message:
        rule.message ??
        `Expected ${rule.path} == ${JSON.stringify(rule.equals)}, got ${JSON.stringify(value)}`,
      rule,
    };
  }

  if (rule.notEmpty === true && !isPresent(value)) {
    return {
      message: rule.message ?? `${rule.path} is required but was empty`,
      rule,
    };
  }

  if (rule.min !== undefined) {
    const number = asNum(value);
    if (number == null || number < rule.min) {
      return {
        message:
          rule.message ??
          `Expected ${rule.path} >= ${rule.min}, got ${JSON.stringify(value)}`,
        rule,
      };
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(rule, 'notEquals') &&
    deepEqual(value, rule.notEquals)
  ) {
    return {
      message:
        rule.message ??
        `Expected ${rule.path} != ${JSON.stringify(rule.notEquals)}, got ${JSON.stringify(value)}`,
      rule,
    };
  }

  if (rule.max !== undefined) {
    const number = asNum(value);
    if (number == null || number > rule.max) {
      return {
        message:
          rule.message ??
          `Expected ${rule.path} <= ${rule.max}, got ${JSON.stringify(value)}`,
        rule,
      };
    }
  }

  if (rule.oneOf !== undefined) {
    const matched = rule.oneOf.some((entry) => deepEqual(entry, value));
    if (!matched) {
      return {
        message:
          rule.message ??
          `Expected ${rule.path} to be one of ${rule.oneOf.map((v) => JSON.stringify(v)).join(', ')}, got ${JSON.stringify(value)}`,
        rule,
      };
    }
  }

  if (rule.matches !== undefined) {
    const pattern = compile(rule.matches);
    if (!pattern) {
      return {
        message: `"${rule.matches}" is not a regular expression this runner can read, so ${rule.path} could not be checked`,
        rule,
      };
    }
    if (!pattern.test(value == null ? '' : String(value))) {
      return {
        message:
          rule.message ??
          `Expected ${rule.path} to match /${rule.matches}/, got ${JSON.stringify(value)}`,
        rule,
      };
    }
  }

  if (rule.contains !== undefined) {
    const needle = rule.contains;
    let matched = false;
    if (typeof value === 'string') {
      matched = value.includes(needle);
    } else if (Array.isArray(value)) {
      matched = value.some((item) => String(item ?? '').includes(needle));
    } else {
      matched = String(value ?? '').includes(needle);
    }
    if (!matched) {
      return {
        message:
          rule.message ??
          `Expected ${rule.path} to contain "${needle}", got ${JSON.stringify(value)}`,
        rule,
      };
    }
  }

  return null;
}

/**
 * Evaluate `require` rules. Paths must be whole `$vars` / `$steps[N]` tokens.
 * A missing path fails the rule (does not throw).
 */
export function evaluateRequire(
  rules: FannyAssertion[],
  scope: {
    vars?: Record<string, unknown>;
    steps?: Record<string, unknown>[];
    timestamp?: string;
    where?: string;
  },
): AssertionFailure | null {
  const tokenScope = FlowTokenScope.run({
    vars: scope.vars,
    steps: scope.steps,
    timestamp: scope.timestamp ?? '',
    where: scope.where,
  });
  return evaluateRequireWithScope(rules, tokenScope);
}

function evaluateRequireWithScope(
  rules: FannyAssertion[],
  scope: TokenScope,
): AssertionFailure | null {
  for (const rule of rules) {
    const value = resolveToken(rule.path, scope);
    const failure = evaluateRule(rule, value);
    if (failure) return failure;
  }
  return null;
}

/**
 * Evaluate `expect` rules against a step result.
 * `path` is a dotted path into the result object.
 */
export function evaluateExpect(
  rules: FannyAssertion[],
  result: Record<string, unknown>,
): AssertionFailure | null {
  for (const rule of rules) {
    const value = resolvePath(result, rule.path);
    const failure = evaluateRule(rule, value);
    if (failure) return failure;
  }
  return null;
}

/**
 * Evaluate assertion rules.
 * - `kind: 'require'` resolves token paths against the run scope
 * - `kind: 'expect'` walks dotted paths into `result`
 */
export function evaluateAssertions(
  rules: FannyAssertion[],
  options:
    | {
        kind: 'require';
        vars?: Record<string, unknown>;
        steps?: Record<string, unknown>[];
        where?: string;
      }
    | {
        kind: 'expect';
        result: Record<string, unknown>;
      },
): AssertionFailure | null {
  if (options.kind === 'require') {
    return evaluateRequire(rules, options);
  }
  return evaluateExpect(rules, options.result);
}

/**
 * Read extract paths from a step result.
 * Null values are included here; {@link applyExtract} skips storing them.
 */
export function extractFields(
  result: Record<string, unknown>,
  extractMap: Record<string, string>,
): Record<string, unknown> {
  const extracted: Record<string, unknown> = {};
  for (const [name, path] of Object.entries(extractMap)) {
    extracted[name] = resolvePath(result, path);
  }
  return extracted;
}

/**
 * Merge extracted fields into `$vars`. Null values are not stored
 * (and do not overwrite an existing var).
 */
export function applyExtract(
  vars: Record<string, unknown>,
  extracted: Record<string, unknown>,
): void {
  for (const [key, value] of Object.entries(extracted)) {
    if (value != null) {
      vars[key] = value;
    }
  }
}
