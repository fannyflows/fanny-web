import type {
  FannyAssertion,
  FannyCatalog,
  FannyFlow,
  FannyRepeat,
  FannyStep,
  FannyWhen,
  FannyExtensions,
} from './types.js';

function asExtensions(raw: unknown): FannyExtensions | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return raw as FannyExtensions;
}

function asAssertion(raw: Record<string, unknown>): FannyAssertion {
  const rule: FannyAssertion = { path: String(raw.path ?? '') };
  if (Object.prototype.hasOwnProperty.call(raw, 'equals')) {
    rule.equals = raw.equals;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'notEquals')) {
    rule.notEquals = raw.notEquals;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'notEmpty')) {
    rule.notEmpty = raw.notEmpty as boolean;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'min')) {
    rule.min = raw.min as number;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'max')) {
    rule.max = raw.max as number;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'contains')) {
    rule.contains = raw.contains as string;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'oneOf')) {
    rule.oneOf = raw.oneOf as unknown[];
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'matches')) {
    rule.matches = raw.matches as string;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'message')) {
    rule.message = raw.message as string;
  }
  return rule;
}

function asWhen(raw: unknown): FannyWhen | undefined {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  const when: FannyWhen = {};
  if (obj.platform !== undefined)
    when.platform = obj.platform as string | string[];
  if (obj.visible !== undefined) {
    when.visible = obj.visible as FannyWhen['visible'];
  }
  if (obj.notVisible !== undefined) {
    when.notVisible = obj.notVisible as FannyWhen['notVisible'];
  }
  if (obj.skipGroup !== undefined) when.skipGroup = Boolean(obj.skipGroup);
  if (obj.timeoutSeconds !== undefined) {
    when.timeoutSeconds = obj.timeoutSeconds as number;
  }
  return when;
}

function asRepeat(raw: unknown): FannyRepeat | undefined {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  const repeat: FannyRepeat = {};
  if (obj.times !== undefined) repeat.times = obj.times as number;
  if (obj.whileVisible !== undefined) {
    repeat.whileVisible = obj.whileVisible as FannyRepeat['whileVisible'];
  }
  if (obj.max !== undefined) repeat.max = obj.max as number;
  return repeat;
}

function asStep(raw: Record<string, unknown>): FannyStep {
  const extractRaw = (raw.extract as Record<string, unknown> | undefined) ?? {};
  const extract: Record<string, string> = {};
  for (const [key, value] of Object.entries(extractRaw)) {
    extract[key] = String(value);
  }

  const requireRaw = (raw.require as unknown[] | undefined) ?? [];
  const expectRaw = (raw.expect as unknown[] | undefined) ?? [];

  const step: FannyStep = {
    id: String(raw.id),
    name: String(raw.name),
    action: String(raw.action),
    params: {
      ...((raw.params as Record<string, unknown> | undefined) ?? {}),
    },
    extract,
    require: requireRaw.map((rule) =>
      asAssertion(rule as Record<string, unknown>),
    ),
    expect: expectRaw.map((rule) =>
      asAssertion(rule as Record<string, unknown>),
    ),
    continueOnFail: Boolean(raw.continueOnFail ?? false),
    alwaysRun: Boolean(raw.alwaysRun ?? false),
    retry: typeof raw.retry === 'number' ? raw.retry : 0,
  };

  if (raw.timeoutSeconds !== undefined) {
    step.timeoutSeconds = raw.timeoutSeconds as number;
  }
  if (typeof raw.group === 'string') step.group = raw.group;
  if (typeof raw.caption === 'string') step.caption = raw.caption;

  const when = asWhen(raw.when);
  if (when) step.when = when;
  const repeat = asRepeat(raw.repeat);
  if (repeat) step.repeat = repeat;

  const extensions = asExtensions(raw.extensions);
  if (extensions) step.extensions = extensions;

  return step;
}

function asFlow(raw: Record<string, unknown>): FannyFlow {
  const rawDomain = typeof raw.domain === 'string' ? raw.domain : 'general';
  const rawLayer = raw.layer;
  // Legacy: domain was used as layer ("ui"). Prefer explicit layer.
  const isLegacyUiDomain = rawDomain === 'ui' && rawLayer == null;
  const layer: 'ui' | 'mw' =
    rawLayer === 'ui' || rawLayer === 'mw'
      ? rawLayer
      : isLegacyUiDomain
        ? 'ui'
        : 'mw';

  const tagsRaw = raw.tags;
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw.filter((t): t is string => typeof t === 'string' && t.length > 0)
    : [];

  const flow: FannyFlow = {
    id: String(raw.id),
    name: String(raw.name),
    description: typeof raw.description === 'string' ? raw.description : '',
    domain: isLegacyUiDomain ? 'general' : rawDomain,
    layer,
    mutates: Boolean(raw.mutates ?? false),
    excludeFromRunAll: Boolean(raw.excludeFromRunAll ?? false),
    hidden: Boolean(raw.hidden ?? false),
    tags,
    steps: ((raw.steps as unknown[]) ?? []).map((step) =>
      asStep(step as Record<string, unknown>),
    ),
  };

  const extensions = asExtensions(raw.extensions);
  if (extensions) flow.extensions = extensions;

  return flow;
}

/**
 * Apply format defaults and shape a validated catalog object into typed flows.
 * Call only after schema + version checks succeed.
 */
export function normalizeCatalog(
  raw: Record<string, unknown>,
  version: string,
): FannyCatalog {
  const catalog: FannyCatalog = {
    fannyFlow: version,
    flows: ((raw.flows as unknown[]) ?? []).map((flow) =>
      asFlow(flow as Record<string, unknown>),
    ),
  };

  if (typeof raw.$schema === 'string') {
    catalog.$schema = raw.$schema;
  }

  const extensions = asExtensions(raw.extensions);
  if (extensions) catalog.extensions = extensions;

  return catalog;
}

/** Deep-clone a step (plain data). */
export function cloneStep(step: FannyStep): FannyStep {
  return structuredClone(step);
}

/** Deep-clone a flow (plain data). */
export function cloneFlow(flow: FannyFlow): FannyFlow {
  return structuredClone(flow);
}
