import {
  compactOutline,
  isTruncatedOutline,
  outlineElements,
} from './compact-outline.js';
import type { OutlineDiff } from './outline-diff.js';

function base(body: Record<string, unknown>): Record<string, unknown> {
  return {
    ok: body.ok === true,
    ...(body.error != null ? { error: String(body.error) } : {}),
  };
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function maps(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
}

export function outlineOf(
  lines: string[],
  status: string,
  view = 'full',
  diff?: OutlineDiff,
): Record<string, unknown> {
  return {
    status,
    count: lines.length,
    truncated: isTruncatedOutline(lines),
    elements: outlineElements(lines),
    view,
    ...(diff
      ? {
          diff: {
            added: diff.added,
            removed: diff.removed,
            changed: diff.changed,
            unchanged: diff.unchanged,
            entries: diff.entries.map((entry) => ({
              mark: entry.mark,
              line: entry.line,
            })),
          },
        }
      : {}),
  };
}

export const StructuredResults = {
  error(message: string): Record<string, unknown> {
    return { ok: false, error: message };
  },

  ping(
    body: Record<string, unknown>,
    meta: {
      mutationsAllowed: boolean;
      bridgeVersion: string;
      uriSource: string;
    },
  ): Record<string, unknown> {
    return {
      ...base(body),
      ...(typeof body.protocol === 'number' ? { protocol: body.protocol } : {}),
      ...(typeof body.flows === 'number' ? { flows: body.flows } : {}),
      ...(typeof body.isRunning === 'boolean'
        ? { isRunning: body.isRunning }
        : {}),
      ...(typeof body.isRecording === 'boolean'
        ? { isRecording: body.isRecording }
        : {}),
      ...(Array.isArray(body.actions)
        ? { actions: stringList(body.actions) }
        : {}),
      ...(Array.isArray(body.features)
        ? { features: stringList(body.features) }
        : {}),
      mutationsAllowed: meta.mutationsAllowed,
      bridgeVersion: meta.bridgeVersion,
      uriSource: meta.uriSource,
    };
  },

  outline(body: Record<string, unknown>): Record<string, unknown> {
    return {
      ...base(body),
      ...(body.ok === true && Array.isArray(body.lines)
        ? outlineOf(stringList(body.lines), 'observed')
        : {}),
    };
  },

  catalog(body: Record<string, unknown>): Record<string, unknown> {
    return {
      ...base(body),
      ...(Array.isArray(body.flows)
        ? {
            flows: maps(body.flows).map((flow) => ({
              ...(typeof flow.id === 'string' ? { id: flow.id } : {}),
              ...(typeof flow.name === 'string' ? { name: flow.name } : {}),
              ...(typeof flow.description === 'string'
                ? { description: flow.description }
                : {}),
              ...(typeof flow.mutates === 'boolean'
                ? { mutates: flow.mutates }
                : {}),
              ...(typeof flow.hidden === 'boolean'
                ? { hidden: flow.hidden }
                : {}),
              ...(typeof flow.excludeFromRunAll === 'boolean'
                ? { excludeFromRunAll: flow.excludeFromRunAll }
                : {}),
              ...(typeof flow.steps === 'number' ? { steps: flow.steps } : {}),
              ...(Array.isArray(flow.tags)
                ? { tags: stringList(flow.tags) }
                : {}),
            })),
          }
        : {}),
    };
  },

  step(
    body: Record<string, unknown>,
    extra: {
      snapshot?: Record<string, unknown>;
      outline?: Record<string, unknown>;
    } = {},
  ): Record<string, unknown> {
    return {
      ...base(body),
      ...(typeof body.action === 'string' ? { action: body.action } : {}),
      ...(typeof body.notRecorded === 'string'
        ? { notRecorded: body.notRecorded }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(body, 'result')
        ? { result: body.result }
        : {}),
      ...(extra.snapshot ? { snapshot: extra.snapshot } : {}),
      ...(extra.outline
        ? { outline: extra.outline }
        : Array.isArray(body.outline)
          ? { outline: outlineOf(stringList(body.outline), 'observed') }
          : {}),
      ...(body.recorded && typeof body.recorded === 'object'
        ? { recorded: body.recorded }
        : {}),
    };
  },

  run(body: Record<string, unknown>): Record<string, unknown> {
    return {
      ...base(body),
      ...(typeof body.started === 'boolean' ? { started: body.started } : {}),
      ...(typeof body.steps === 'number' ? { steps: body.steps } : {}),
      ...(Array.isArray(body.flowIds)
        ? { flowIds: stringList(body.flowIds) }
        : typeof body.flowId === 'string'
          ? { flowIds: [body.flowId] }
          : {}),
    };
  },

  report(body: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {
      ...base(body),
      ...(typeof body.format === 'string' ? { format: body.format } : {}),
      ...(typeof body.isBatch === 'boolean' ? { isBatch: body.isBatch } : {}),
      ...(typeof body.flowId === 'string' ? { flowId: body.flowId } : {}),
      ...(typeof body.report === 'string' ? { report: body.report } : {}),
    };
    if (typeof body.report === 'string' && body.format === 'json') {
      try {
        const report = JSON.parse(body.report) as Record<string, unknown>;
        if (typeof report.status === 'string') out.status = report.status;
        if (report.summary && typeof report.summary === 'object') {
          out.summary = report.summary;
        }
      } catch {
        /* keep raw */
      }
    }
    if (typeof body.report === 'string' && body.format === 'batch') {
      try {
        const report = JSON.parse(body.report) as Record<string, unknown>;
        for (const key of [
          'status',
          'total',
          'done',
          'passed',
          'failed',
        ] as const) {
          if (
            typeof report[key] === 'number' ||
            typeof report[key] === 'string'
          ) {
            out[key] = report[key];
          }
        }
        if (Array.isArray(report.flows)) out.flows = report.flows;
        if (Array.isArray(report.pending)) out.pending = report.pending;
      } catch {
        /* keep raw */
      }
    }
    return out;
  },

  recording(
    action: string,
    body: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      ...base(body),
      action,
      ...(typeof body.isRecording === 'boolean'
        ? { isRecording: body.isRecording }
        : {}),
      ...(typeof body.started === 'boolean' ? { started: body.started } : {}),
      ...(typeof body.stopped === 'boolean' ? { stopped: body.stopped } : {}),
      ...(typeof body.hasLatest === 'boolean'
        ? { hasLatest: body.hasLatest }
        : {}),
      ...(typeof body.steps === 'number' ? { steps: body.steps } : {}),
      ...(typeof body.catalog === 'string' ? { catalog: body.catalog } : {}),
    };
  },
};

export function linesOf(
  body: Record<string, unknown>,
  field = 'lines',
): string[] {
  const raw = body[field];
  if (Array.isArray(raw) && raw.every((row) => typeof row === 'string')) {
    return raw as string[];
  }
  throw new Error('Fanny returned an invalid outline.');
}

export function outlineText(lines: string[], status: string): string {
  const truncated = isTruncatedOutline(lines);
  const rows = compactOutline(lines);
  return [
    `fanny-outline/1 status=${status} count=${lines.length} truncated=${truncated}`,
    ...(rows ? [rows] : []),
  ].join('\n');
}
