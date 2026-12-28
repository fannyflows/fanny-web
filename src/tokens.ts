import { InterpolationError } from './errors.js';
import { resolvePath } from './path.js';
import { RANDOM_NAMES, type FlowRandom } from './random.js';

/** What a token reads from. */
export type FlowTokenKind =
  'params' | 'vars' | 'steps' | 'today' | 'timestamp' | 'random';

/** One `$token` found in a string. */
export type FlowToken = {
  kind: FlowTokenKind;
  raw: string;
  path: string;
  start: number;
  end: number;
  stepIndex?: number;
  dayOffset: number;
  dateField?: string;
};

export type FlowTokenValue =
  { ok: true; value: unknown } | { ok: false; problem: string };

/**
 * What a `$token` can see.
 * A scope resolves only the kinds it owns; other tokens stay literal.
 */
export class FlowTokenScope {
  readonly owns: ReadonlySet<FlowTokenKind>;
  readonly params: Record<string, unknown>;
  readonly vars: Record<string, unknown>;
  readonly steps: Record<string, unknown>[];
  readonly timestamp: string;
  readonly random: FlowRandom | undefined;
  readonly where: string | undefined;
  readonly now: Date;

  private constructor(init: {
    owns: ReadonlySet<FlowTokenKind>;
    params?: Record<string, unknown>;
    vars?: Record<string, unknown>;
    steps?: Record<string, unknown>[];
    timestamp?: string;
    random?: FlowRandom;
    where?: string;
    now?: Date;
  }) {
    this.owns = init.owns;
    this.params = init.params ?? {};
    this.vars = init.vars ?? {};
    this.steps = init.steps ?? [];
    this.timestamp = init.timestamp ?? '';
    this.random = init.random;
    this.where = init.where;
    this.now = init.now ?? new Date();
  }

  /** Expander scope: `$params` from the calling `ui.runFlow` step. */
  static params(
    params: Record<string, unknown>,
    options: { where: string },
  ): FlowTokenScope {
    return new FlowTokenScope({
      owns: new Set<FlowTokenKind>(['params']),
      params,
      where: options.where,
    });
  }

  /** Run scope: `$vars`, `$steps`, `$today`, `$timestamp`, `$random`. */
  static run(options: {
    vars?: Record<string, unknown>;
    steps?: Record<string, unknown>[];
    timestamp: string;
    random?: FlowRandom;
    where?: string;
    now?: Date;
  }): FlowTokenScope {
    const owns = new Set<FlowTokenKind>([
      'vars',
      'steps',
      'today',
      'timestamp',
    ]);
    if (options.random) owns.add('random');
    return new FlowTokenScope({
      owns,
      vars: options.vars,
      steps: options.steps,
      timestamp: options.timestamp,
      random: options.random,
      where: options.where,
      now: options.now,
    });
  }

  /** Full scope (params + run) — useful for tests and host tooling. */
  static all(options: {
    params?: Record<string, unknown>;
    vars?: Record<string, unknown>;
    steps?: Record<string, unknown>[];
    timestamp?: string;
    random?: FlowRandom;
    where?: string;
    now?: Date;
  }): FlowTokenScope {
    return new FlowTokenScope({
      owns: new Set<FlowTokenKind>([
        'params',
        'vars',
        'steps',
        'today',
        'timestamp',
        'random',
      ]),
      ...options,
      timestamp: options.timestamp ?? '',
    });
  }

  handles(kind: FlowTokenKind): boolean {
    return this.owns.has(kind);
  }

  valueOf(token: FlowToken): FlowTokenValue {
    switch (token.kind) {
      case 'params':
        return this.fromMap(token, this.params, 'params');
      case 'vars':
        return this.fromMap(token, this.vars, 'flow vars');
      case 'steps':
        return this.fromStep(token);
      case 'today':
        return { ok: true, value: this.today(token) };
      case 'timestamp':
        return { ok: true, value: this.timestamp };
      case 'random':
        return this.fromRandom(token);
    }
  }

  private at(): string {
    return this.where ? ` in ${this.where}` : '';
  }

  private static namesOf(source: Record<string, unknown>): string {
    const keys = Object.keys(source).sort();
    return keys.length === 0 ? 'nothing' : keys.join(', ');
  }

  private fromRandom(token: FlowToken): FlowTokenValue {
    const available = RANDOM_NAMES.join(', ');
    if (!this.random || token.path !== tokenName(token.path)) {
      return {
        ok: false,
        problem: `${token.raw}${this.at()}: unknown $random token (available: ${available})`,
      };
    }
    const value = this.random.next(token.path);
    if (value === undefined) {
      return {
        ok: false,
        problem: `${token.raw}${this.at()}: unknown $random token (available: ${available})`,
      };
    }
    return { ok: true, value };
  }

  private fromMap(
    token: FlowToken,
    source: Record<string, unknown>,
    label: string,
  ): FlowTokenValue {
    if (Object.prototype.hasOwnProperty.call(source, token.path)) {
      return { ok: true, value: source[token.path] };
    }
    const name = tokenName(token.path);
    if (!Object.prototype.hasOwnProperty.call(source, name)) {
      return {
        ok: false,
        problem: `${token.raw}${this.at()}: no "${name}" in ${label} (available: ${FlowTokenScope.namesOf(source)})`,
      };
    }
    const value = resolvePath(source, token.path);
    if (value == null && token.path !== name) {
      return {
        ok: false,
        problem: `${token.raw}${this.at()}: "${name}" in ${label} has nothing at "${token.path.slice(name.length)}"`,
      };
    }
    return { ok: true, value };
  }

  private fromStep(token: FlowToken): FlowTokenValue {
    const index = token.stepIndex!;
    if (index < 0 || index >= this.steps.length) {
      return {
        ok: false,
        problem: `${token.raw}${this.at()}: step index ${index} is out of range (${this.steps.length} steps completed so far)`,
      };
    }
    return this.fromMap(
      token,
      this.steps[index]!,
      `the results of step ${index}`,
    );
  }

  private today(token: FlowToken): string {
    const base = new Date(
      this.now.getFullYear(),
      this.now.getMonth(),
      this.now.getDate(),
    );
    base.setDate(base.getDate() + token.dayOffset);
    const year = base.getFullYear();
    const month = base.getMonth() + 1;
    const day = base.getDate();
    // Local calendar only. `$today` and `$today.iso` are both YYYY-MM-DD
    // (zero-padded). `.day` / `.month` / `.year` are unpadded integer strings.
    switch (token.dateField) {
      case 'day':
        return String(day);
      case 'month':
        return String(month);
      case 'year':
        return String(year);
      case 'iso':
      default:
        return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
}

function tokenName(path: string): string {
  if (!path) return '';
  const head = path.split('.')[0]!;
  const bracket = head.indexOf('[');
  return bracket === -1 ? head : head.slice(0, bracket);
}

/** Dotted path with optional `[index]` on any segment. */
const PATH = '[A-Za-z0-9_]+(?:\\[\\d+\\])?(?:\\.[A-Za-z0-9_]+(?:\\[\\d+\\])?)*';

/**
 * Every token Fanny understands, in one grammar.
 * A token ends at the first character that cannot be part of it.
 */
export const TOKEN_PATTERN = new RegExp(
  `\\$(?:(params|vars|random)\\.(${PATH})|steps\\[(\\d+)\\]\\.(${PATH})|(today)(?:([+-]\\d+)d)?(?:\\.(day|month|year|iso))?|(timestamp))`,
  'g',
);

function tokenOf(match: RegExpExecArray): FlowToken {
  const prefix = match[1];
  if (prefix != null) {
    const kind: FlowTokenKind =
      prefix === 'params' ? 'params' : prefix === 'random' ? 'random' : 'vars';
    return {
      kind,
      raw: match[0],
      path: match[2]!,
      start: match.index,
      end: match.index + match[0].length,
      dayOffset: 0,
    };
  }
  if (match[3] != null) {
    return {
      kind: 'steps',
      raw: match[0],
      path: match[4]!,
      start: match.index,
      end: match.index + match[0].length,
      stepIndex: Number(match[3]),
      dayOffset: 0,
    };
  }
  if (match[5] != null) {
    const offset = match[6];
    return {
      kind: 'today',
      raw: match[0],
      path: '',
      start: match.index,
      end: match.index + match[0].length,
      dayOffset: offset == null ? 0 : Number(offset),
      dateField: match[7],
    };
  }
  return {
    kind: 'timestamp',
    raw: match[0],
    path: '',
    start: match.index,
    end: match.index + match[0].length,
    dayOffset: 0,
  };
}

/** Every token in `text`, in order. */
export function tokensIn(text: string): FlowToken[] {
  const out: FlowToken[] = [];
  const re = new RegExp(TOKEN_PATTERN.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    out.push(tokenOf(match));
  }
  return out;
}

/** Whether `text` is exactly one token. */
export function isWholeToken(text: string): boolean {
  const found = tokensIn(text);
  return (
    found.length === 1 && found[0]!.start === 0 && found[0]!.end === text.length
  );
}

/**
 * Resolve every token in `value`, walking maps and lists.
 * @throws {InterpolationError} when a owned token cannot be resolved
 */
export function resolveValue(value: unknown, scope: FlowTokenScope): unknown {
  if (value !== null && typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.map((child) => resolveValue(child, scope));
    }
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>,
    )) {
      out[key] = resolveValue(child, scope);
    }
    return out;
  }
  if (typeof value === 'string') return resolveString(value, scope);
  return value;
}

/**
 * Resolve tokens in a string.
 * A string that is exactly one token keeps the value's type.
 */
export function resolveString(text: string, scope: FlowTokenScope): unknown {
  const matches = tokensIn(text);
  if (matches.length === 0) return text;

  if (
    matches.length === 1 &&
    matches[0]!.start === 0 &&
    matches[0]!.end === text.length
  ) {
    const token = matches[0]!;
    if (!scope.handles(token.kind)) return text;
    const resolved = scope.valueOf(token);
    if (!resolved.ok) throw new InterpolationError(resolved.problem);
    return resolved.value;
  }

  let out = '';
  let cursor = 0;
  for (const token of matches) {
    if (!scope.handles(token.kind)) continue;
    const resolved = scope.valueOf(token);
    if (!resolved.ok) throw new InterpolationError(resolved.problem);
    out += text.slice(cursor, token.start);
    out += String(resolved.value);
    cursor = token.end;
  }
  out += text.slice(cursor);
  return out;
}

/** Like {@link resolveString} but always returns a string. */
export function resolveText(text: string, scope: FlowTokenScope): string {
  return String(resolveString(text, scope));
}

/**
 * Resolve a `require` path that must be one whole token.
 * Returns `null` for missing / malformed paths (never throws).
 */
export function resolveToken(path: string, scope: FlowTokenScope): unknown {
  const matches = tokensIn(path);
  if (
    matches.length !== 1 ||
    matches[0]!.start !== 0 ||
    matches[0]!.end !== path.length
  ) {
    return null;
  }
  const token = matches[0]!;
  if (!scope.handles(token.kind)) return null;
  const resolved = scope.valueOf(token);
  return resolved.ok ? resolved.value : null;
}
