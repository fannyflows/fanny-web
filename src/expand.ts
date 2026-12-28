import { ExpandError } from './errors.js';
import { MAX_RUN_FLOW_DEPTH } from './format.js';
import { cloneFlow, cloneStep } from './normalize.js';
import { FlowTokenScope, resolveText, resolveValue } from './tokens.js';
import type {
  FannyAssertion,
  FannyCatalog,
  FannyFlow,
  FannyStep,
} from './types.js';

const RUN_FLOW_ACTION = 'ui.runFlow';

export type ExpandFlowOptions = {
  /** Override default max depth (spec: 5). */
  maxDepth?: number;
};

function flowsById(
  catalog: FannyCatalog | FannyFlow[] | Map<string, FannyFlow>,
): Map<string, FannyFlow> {
  if (catalog instanceof Map) return catalog;
  const list = Array.isArray(catalog) ? catalog : catalog.flows;
  return new Map(list.map((flow) => [flow.id, flow]));
}

function mergeGroup(
  parentName: string,
  childGroup: string | undefined,
): string {
  if (!childGroup) return parentName;
  return `${parentName} / ${childGroup}`;
}

function resolveAssertion(
  rule: FannyAssertion,
  scope: FlowTokenScope,
): FannyAssertion {
  const next: FannyAssertion = {
    path: resolveText(rule.path, scope),
  };
  if (Object.prototype.hasOwnProperty.call(rule, 'equals')) {
    next.equals = resolveValue(rule.equals, scope);
  }
  if (Object.prototype.hasOwnProperty.call(rule, 'notEquals')) {
    next.notEquals = resolveValue(rule.notEquals, scope);
  }
  if (rule.notEmpty !== undefined) next.notEmpty = rule.notEmpty;
  if (rule.min !== undefined) next.min = rule.min;
  if (rule.max !== undefined) next.max = rule.max;
  if (rule.contains !== undefined) {
    next.contains = resolveText(rule.contains, scope);
  }
  if (rule.oneOf !== undefined) {
    next.oneOf = resolveValue(rule.oneOf, scope) as unknown[];
  }
  if (rule.matches !== undefined) {
    next.matches = resolveText(rule.matches, scope);
  }
  if (rule.message !== undefined) {
    next.message = resolveText(rule.message, scope);
  }
  return next;
}

function substituteParams(
  step: FannyStep,
  callParams: Record<string, unknown>,
  parentStepId: string,
): FannyStep {
  const scope = FlowTokenScope.params(callParams, {
    where: `ui.runFlow "${parentStepId}"`,
  });
  const copy = cloneStep(step);
  copy.params = resolveValue(copy.params, scope) as Record<string, unknown>;
  copy.require = copy.require.map((rule) => resolveAssertion(rule, scope));
  copy.expect = copy.expect.map((rule) => resolveAssertion(rule, scope));
  if (copy.when) {
    if (copy.when.visible) {
      copy.when.visible = resolveValue(
        copy.when.visible,
        scope,
      ) as typeof copy.when.visible;
    }
    if (copy.when.notVisible) {
      copy.when.notVisible = resolveValue(
        copy.when.notVisible,
        scope,
      ) as typeof copy.when.notVisible;
    }
  }
  if (copy.repeat?.whileVisible) {
    copy.repeat.whileVisible = resolveValue(
      copy.repeat.whileVisible,
      scope,
    ) as typeof copy.repeat.whileVisible;
  }
  return copy;
}

function expandSteps(
  steps: FannyStep[],
  lookup: Map<string, FannyFlow>,
  depth: number,
  stack: Set<string>,
  maxDepth: number,
): FannyStep[] {
  const out: FannyStep[] = [];

  for (const step of steps) {
    if (step.action !== RUN_FLOW_ACTION) {
      out.push(step);
      continue;
    }

    if (step.repeat != null) {
      throw new ExpandError(
        `ui.runFlow does not support repeat on step "${step.id}"`,
      );
    }

    const flowId = step.params.flowId;
    if (typeof flowId !== 'string' || flowId.length === 0) {
      throw new ExpandError(`ui.runFlow missing flowId on step "${step.id}"`);
    }
    if (depth >= maxDepth) {
      throw new ExpandError(
        `ui.runFlow depth exceeded (${maxDepth}) at "${flowId}"`,
      );
    }
    if (stack.has(flowId)) {
      throw new ExpandError(`ui.runFlow cycle involving "${flowId}"`);
    }

    const child = lookup.get(flowId);
    if (!child) {
      throw new ExpandError(`Unknown flowId "${flowId}" for ui.runFlow`);
    }

    const callParams = { ...step.params };
    delete callParams.flowId;

    const substituted = child.steps.map((childStep) =>
      substituteParams(childStep, callParams, step.id),
    );

    const nested = expandSteps(
      substituted,
      lookup,
      depth + 1,
      new Set([...stack, flowId]),
      maxDepth,
    );

    for (let i = 0; i < nested.length; i++) {
      const nestedStep = nested[i]!;
      const copy = cloneStep(nestedStep);
      copy.id = `${step.id}__${nestedStep.id}`;
      copy.group = mergeGroup(step.name, nestedStep.group);
      if (i === 0 && step.when) {
        copy.when = { ...step.when, skipGroup: true };
      }
      out.push(copy);
    }
  }

  return out;
}

/**
 * Inline every `ui.runFlow` step in `flow` before execution.
 *
 * - Child step ids are prefixed `{callerId}__`
 * - Extra params (besides `flowId`) become `$params` for the child
 * - Depth must not exceed 5; cycles are rejected
 *
 * @throws {ExpandError} for unknown ids, cycles, depth, or missing flowId
 * @throws {InterpolationError} for a `$params` the caller never passed
 */
export function expandFlow(
  flow: FannyFlow,
  catalog: FannyCatalog | FannyFlow[] | Map<string, FannyFlow>,
  options: ExpandFlowOptions = {},
): FannyFlow {
  const maxDepth = options.maxDepth ?? MAX_RUN_FLOW_DEPTH;
  const lookup = flowsById(catalog);
  const expanded = cloneFlow(flow);
  expanded.steps = expandSteps(
    expanded.steps,
    lookup,
    0,
    new Set([flow.id]),
    maxDepth,
  );
  return expanded;
}
