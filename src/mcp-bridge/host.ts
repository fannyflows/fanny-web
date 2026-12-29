import { evaluateExpect } from '../assertions.js';
import { loadCatalog } from '../catalog.js';
import { createHud, type FannyHud } from '../hud/hud.js';
import type { HudRecorder } from '../hud/recorder.js';
import { toJsonReport, toJunitReport } from '../reports.js';
import { createRunner, type FannyRunner } from '../runner/runner.js';
import type { FlowRunResult } from '../runner/types.js';
import type {
  FannyAssertion,
  FannyCatalog,
  FannyFlow,
  FannyStep,
} from '../types.js';
import { DEFAULT_TEST_ID_ATTRIBUTE } from '../web.js';
import { collectOutlineLines } from './outline.js';
import { BRIDGE_PROTOCOL, type BridgeMethod } from './protocol.js';

export type McpBridgeHostOptions = {
  /** Feature flag. The host refuses work when false. */
  enabled: boolean;
  catalog: () => FannyCatalog;
  /** Register host `app.*` actions on the runner used for step/run. */
  registerActions?: (runner: FannyRunner) => void;
  resolveL10n?: (key: string) => string | undefined;
  captureScreenshot?: (name: string) => Promise<Uint8Array> | Uint8Array;
  document?: Document;
  testIdAttribute?: string;
  /** Flows shown by Run All (defaults to non-hidden / non-excluded). */
  runAllFlows?: (catalog: FannyCatalog) => FannyFlow[];
  /** Called before each flow in a batch so the demo returns home. */
  resetBeforeFlow?: () => void;
};

type RunState = {
  kind: 'single' | 'batch';
  status: 'running' | 'completed' | 'error' | 'stopped';
  flowIds: string[];
  results: FlowRunResult[];
  pending: string[];
  startedAt: number;
};

const PORTABLE_ACTIONS = [
  'ui.tap',
  'ui.enterText',
  'ui.clearText',
  'ui.readText',
  'ui.waitFor',
  'ui.waitUntilGone',
  'ui.scrollUntil',
  'ui.hotkey',
  'ui.selectOption',
  'ui.confirmDialog',
  'ui.drag',
  'ui.assertAbove',
  'ui.auditScreen',
  'ui.screenshot',
  'ui.hideKeyboard',
  'ui.back',
  'ui.confirm',
  'ui.ask',
  'ui.runFlow',
] as const;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function summaryOf(result: FlowRunResult): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const step of result.steps) {
    summary[step.outcome] = (summary[step.outcome] ?? 0) + 1;
  }
  return summary;
}

function failureRows(result: FlowRunResult) {
  return result.steps
    .filter((step) => step.outcome === 'failed' || step.outcome === 'blocked')
    .map((step) => ({
      id: step.stepId,
      action: step.action,
      outcome: step.outcome,
      error: step.error ?? '',
    }));
}

function mcpStep(
  action: string,
  params: Record<string, unknown>,
  expectRules: FannyAssertion[],
): FannyStep {
  return {
    id: 'mcp_step',
    name: action,
    action,
    params,
    extract: {},
    require: [],
    expect: expectRules,
    continueOnFail: false,
    alwaysRun: false,
    retry: 0,
  };
}

/**
 * In-page Fanny surface for the MCP bridge.
 *
 * Load only behind a development or feature flag.
 */
export function createMcpBridgeHost(options: McpBridgeHostOptions) {
  if (!options.enabled) {
    throw new Error(
      'MCP bridge host requires enabled: true behind a development flag.',
    );
  }

  const doc = options.document ?? document;
  const testIdAttribute = options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE;
  const pickRunAll =
    options.runAllFlows ??
    ((catalog: FannyCatalog) =>
      catalog.flows.filter((flow) => !flow.hidden && !flow.excludeFromRunAll));

  let hud: FannyHud | undefined;
  let recorder: HudRecorder | undefined;
  let latestRecording: string | undefined;
  let runState: RunState | undefined;
  let stepSerial: Promise<unknown> = Promise.resolve();
  const recordedExtra: Array<Record<string, unknown>> = [];
  let catalogOverride: FannyCatalog | undefined;

  const activeCatalog = () => catalogOverride ?? options.catalog();

  const ensureHud = (): FannyHud => {
    if (!hud) {
      hud = createHud({
        enabled: true,
        document: doc,
        pace: 'fast',
        paceControl: true,
        recorder: true,
      });
      recorder = hud.recorder;
    }
    return hud;
  };

  const makeRunner = (catalog: FannyCatalog): FannyRunner => {
    const overlay = ensureHud();
    const runner = createRunner({
      enabled: true,
      catalog,
      pace: () => overlay.pace,
      paceGate: (signal) => overlay.waitPaceGate(signal),
      dom: {
        resolveL10n: options.resolveL10n,
        root: doc,
        testIdAttribute,
        ...(options.captureScreenshot
          ? {
              captureScreenshot: async (info: {
                name: string;
                root: ParentNode;
              }) => {
                const bytes = await options.captureScreenshot!(info.name);
                return { bytes: bytes.byteLength };
              },
            }
          : {}),
      },
      hooks: overlay.hooks,
    });
    options.registerActions?.(runner);
    return runner;
  };

  const outlineLines = () => collectOutlineLines(doc, testIdAttribute);

  const actionNames = (): string[] => {
    const names = new Set<string>(PORTABLE_ACTIONS);
    const catalog = activeCatalog();
    for (const flow of catalog.flows) {
      for (const step of flow.steps) names.add(step.action);
    }
    const runner = createRunner({
      enabled: true,
      catalog,
      pace: 'fast',
      dom: { root: doc, testIdAttribute },
    });
    const original = runner.registerAction.bind(runner);
    runner.registerAction = (name, handler, registerOptions) => {
      names.add(name);
      original(name, handler, registerOptions);
    };
    options.registerActions?.(runner);
    return [...names].sort();
  };

  const handlePing = () => {
    const catalog = activeCatalog();
    return {
      ok: true,
      protocol: BRIDGE_PROTOCOL,
      flows: catalog.flows.length,
      actions: actionNames(),
      features: ['stepRecording', 'stepExpect', 'recordingExport'],
      isRunning: runState?.status === 'running',
      isRecording: Boolean(recorder?.recording),
    };
  };

  const handleOutline = () => ({
    ok: true,
    lines: outlineLines(),
  });

  const handleCatalog = () => {
    const catalog = activeCatalog();
    return {
      ok: true,
      flows: catalog.flows.map((flow) => ({
        id: flow.id,
        name: flow.name,
        description: flow.description ?? '',
        mutates: Boolean(flow.mutates),
        hidden: Boolean(flow.hidden),
        excludeFromRunAll: Boolean(flow.excludeFromRunAll),
        tags: flow.tags ?? [],
        steps: flow.steps.length,
      })),
    };
  };

  const runStep = async (params: Record<string, string>) => {
    const action = (params.action ?? '').trim();
    if (!action)
      return { ok: false, error: 'step requires a nonempty action.' };

    let stepParams: Record<string, unknown> = {};
    if (params.params) {
      try {
        stepParams = JSON.parse(params.params) as Record<string, unknown>;
      } catch {
        return { ok: false, error: 'params must be a JSON object string.' };
      }
    }

    let expectRules: FannyAssertion[] = [];
    if (params.expect) {
      try {
        expectRules = JSON.parse(params.expect) as FannyAssertion[];
      } catch {
        return { ok: false, error: 'expect must be a JSON array string.' };
      }
    }

    const catalog = activeCatalog();
    const runner = makeRunner(catalog);
    const step = mcpStep(action, stepParams, expectRules);
    const flow: FannyFlow = {
      id: '_mcp_step',
      name: 'MCP step',
      description: '',
      domain: '',
      layer: 'ui',
      mutates: false,
      excludeFromRunAll: true,
      hidden: true,
      tags: [],
      steps: [step],
    };

    const result = await runner.runFlow(flow, { catalog });
    const stepResult = result.steps[0];
    if (
      !stepResult ||
      stepResult.outcome === 'failed' ||
      stepResult.outcome === 'blocked'
    ) {
      return {
        ok: false,
        error: stepResult?.error ?? result.error ?? 'step failed',
        action,
        result: stepResult?.result ?? {},
        outline: outlineLines(),
      };
    }

    if (expectRules.length > 0) {
      const failure = evaluateExpect(expectRules, stepResult.result);
      if (failure) {
        return {
          ok: false,
          error: failure.message,
          action,
          result: stepResult.result,
          outline: outlineLines(),
        };
      }
    }

    let recorded: Record<string, unknown> | undefined;
    let notRecorded: string | undefined;
    if (recorder?.recording) {
      if (action.startsWith('ui.') || action.startsWith('app.')) {
        recorded = {
          id: `step-${recorder.steps().length + recordedExtra.length + 1}`,
          name: action,
          action,
          params: stepParams,
          ...(expectRules.length > 0 ? { expect: expectRules } : {}),
        };
        recordedExtra.push(recorded);
      } else {
        notRecorded = 'Action is not recorded.';
      }
    }

    return {
      ok: true,
      action,
      result: stepResult.result,
      ...(recorded ? { recorded } : {}),
      ...(notRecorded ? { notRecorded } : {}),
    };
  };

  const startFlows = (ids: string[], seed?: number): RunState => {
    const overlay = ensureHud();
    overlay.setPace('fast');
    const catalog = activeCatalog();
    const runner = makeRunner(catalog);
    const state: RunState = {
      kind: ids.length > 1 ? 'batch' : 'single',
      status: 'running',
      flowIds: ids,
      results: [],
      pending: [...ids],
      startedAt: Date.now(),
    };
    runState = state;
    void overlay.run(async (signal) => {
      for (const id of ids) {
        if (signal.aborted) {
          state.status = 'stopped';
          break;
        }
        options.resetBeforeFlow?.();
        const result = await runner.runFlow(id, {
          catalog,
          signal,
          ...(seed != null ? { seed } : {}),
        });
        state.results.push(result);
        state.pending = state.pending.filter((flowId) => flowId !== id);
        if (signal.aborted || result.status === 'cancelled') {
          state.status = 'stopped';
          break;
        }
      }
      if (state.status === 'running') {
        state.status = state.results.some((r) => r.status === 'fail')
          ? 'error'
          : 'completed';
      }
    });
    return state;
  };

  const handleRun = (params: Record<string, string>) => {
    if (runState?.status === 'running') {
      return { ok: false, error: 'a flow is already running' };
    }

    if (params.json) {
      const loaded = loadCatalog(params.json);
      const catalog = loaded.catalog;
      const flowIds = catalog.flows.map((f) => f.id);
      const steps = catalog.flows.reduce((n, f) => n + f.steps.length, 0);
      const needsConfirm = catalog.flows.some((f) => f.mutates);
      if (needsConfirm && params.confirm !== 'true') {
        return {
          ok: false,
          error: 'confirm=true is required for mutating flows',
        };
      }
      const seed =
        params.seed != null ? Number.parseInt(params.seed, 10) : undefined;
      catalogOverride = catalog;
      startFlows(flowIds, Number.isFinite(seed) ? seed : undefined);
      return { ok: true, started: true, flowIds, steps };
    }

    const flowId = params.flowId;
    if (!flowId) {
      return { ok: false, error: 'run requires flowId or json' };
    }
    const catalog = activeCatalog();
    const flow = catalog.flows.find((f) => f.id === flowId);
    if (!flow) return { ok: false, error: `Unknown flow id "${flowId}"` };
    if ((flow.mutates || flow.excludeFromRunAll) && params.confirm !== 'true') {
      return {
        ok: false,
        error: 'confirm=true is required for mutating or excluded flows',
      };
    }
    const seed =
      params.seed != null ? Number.parseInt(params.seed, 10) : undefined;
    catalogOverride = undefined;
    startFlows([flowId], Number.isFinite(seed) ? seed : undefined);
    return {
      ok: true,
      started: true,
      flowIds: [flowId],
      steps: flow.steps.length,
    };
  };

  const handleRunAll = (params: Record<string, string>) => {
    if (runState?.status === 'running') {
      return { ok: false, error: 'a flow is already running' };
    }
    catalogOverride = undefined;
    const catalog = activeCatalog();
    let flows = pickRunAll(catalog);
    if (params.only) {
      const ids = params.only
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      const resolved: FannyFlow[] = [];
      for (const id of ids) {
        const found = catalog.flows.find((flow) => flow.id === id);
        if (!found) return { ok: false, error: `Unknown flow id "${id}"` };
        resolved.push(found);
      }
      flows = resolved;
    }
    if (flows.some((f) => f.mutates) && params.confirm !== 'true') {
      return {
        ok: false,
        error: `confirm=true is required for mutating flows: ${flows
          .filter((f) => f.mutates)
          .map((f) => f.id)
          .join(',')}`,
      };
    }
    const seed =
      params.seed != null ? Number.parseInt(params.seed, 10) : undefined;
    const ids = flows.map((f) => f.id);
    startFlows(ids, Number.isFinite(seed) ? seed : undefined);
    return {
      ok: true,
      started: true,
      flowIds: ids,
      steps: flows.reduce((n, f) => n + f.steps.length, 0),
    };
  };

  const handleReport = (params: Record<string, string>) => {
    const format = params.format ?? 'json';
    if (!runState) {
      return {
        ok: true,
        format,
        report: JSON.stringify({ status: 'idle' }),
      };
    }

    if (format === 'batch') {
      const flows = runState.results.map((result) => ({
        flowId: result.flow.id,
        name: result.flow.name,
        status:
          result.status === 'pass'
            ? 'completed'
            : result.status === 'cancelled'
              ? 'stopped'
              : 'error',
        steps: result.flow.steps.length,
        ran: result.steps.filter((s) => s.outcome !== 'skipped').length,
        summary: summaryOf(result),
        failures: failureRows(result),
      }));
      const passed = runState.results.filter((r) => r.status === 'pass').length;
      const failed = runState.results.filter((r) => r.status === 'fail').length;
      const report = {
        status: runState.status === 'completed' ? 'completed' : runState.status,
        total: runState.flowIds.length,
        done: runState.results.length,
        passed,
        failed,
        elapsedMs: Date.now() - runState.startedAt,
        flows,
        pending: runState.pending,
      };
      return {
        ok: true,
        format: 'batch',
        isBatch: true,
        report: JSON.stringify(report),
      };
    }

    const result =
      (params.flowId
        ? runState.results.find((r) => r.flow.id === params.flowId)
        : undefined) ?? runState.results[runState.results.length - 1];

    if (runState.status === 'running' && !result) {
      return {
        ok: true,
        format,
        flowId: runState.flowIds[0],
        report: JSON.stringify({
          status: 'running',
          flow: { id: runState.flowIds[0] },
        }),
      };
    }
    if (!result) {
      return { ok: true, format, report: JSON.stringify({ status: 'idle' }) };
    }

    if (format === 'junit') {
      return {
        ok: true,
        format,
        flowId: result.flow.id,
        report: toJunitReport(result),
      };
    }
    if (format === 'failure' || format === 'cucumber') {
      return {
        ok: true,
        format,
        flowId: result.flow.id,
        report: JSON.stringify({
          status: result.status === 'pass' ? 'completed' : 'error',
          failures: failureRows(result),
        }),
      };
    }

    return {
      ok: true,
      format: 'json',
      flowId: result.flow.id,
      report: JSON.stringify({
        status:
          runState.status === 'running'
            ? 'running'
            : result.status === 'pass'
              ? 'completed'
              : result.status === 'cancelled'
                ? 'stopped'
                : 'error',
        flow: { id: result.flow.id, name: result.flow.name },
        summary: summaryOf(result),
        steps: result.steps.map((step) => ({
          id: step.stepId,
          action: step.action,
          outcome: step.outcome,
          error: step.error,
          result: step.result,
        })),
        raw: JSON.parse(toJsonReport(result)),
      }),
    };
  };

  const handleClose = () => {
    ensureHud().dismiss();
    return { ok: true };
  };

  const handleShot = async () => {
    if (!options.captureScreenshot) {
      return {
        ok: false,
        error:
          'fanny_shot has no pixel capture on this host; pass captureScreenshot to the MCP bridge host',
      };
    }
    const bytes = await options.captureScreenshot('mcp-shot');
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return {
      ok: true,
      png: bytesToBase64(data),
      width: 0,
      height: 0,
    };
  };

  const handleRecording = (params: Record<string, string>) => {
    const action = params.action ?? 'status';
    const overlay = ensureHud();
    const rec = overlay.recorder;
    if (!rec) {
      return { ok: false, error: 'Recorder is not available on this host.' };
    }
    recorder = rec;

    if (action === 'start') {
      recordedExtra.length = 0;
      rec.start();
      return { ok: true, action, started: true, isRecording: true };
    }
    if (action === 'stop') {
      rec.stop();
      latestRecording = mergeRecordingCatalog(rec.catalogJson(), recordedExtra);
      return {
        ok: true,
        action,
        stopped: true,
        isRecording: false,
        hasLatest: true,
        steps: rec.steps().length + recordedExtra.length,
      };
    }
    if (action === 'status') {
      return {
        ok: true,
        action,
        isRecording: rec.recording,
        hasLatest: Boolean(latestRecording),
        steps: rec.steps().length + recordedExtra.length,
      };
    }
    if (action === 'latest') {
      const catalog =
        latestRecording ??
        mergeRecordingCatalog(rec.catalogJson(), recordedExtra);
      return {
        ok: true,
        action,
        hasLatest: Boolean(catalog),
        catalog,
        steps: rec.steps().length + recordedExtra.length,
      };
    }
    if (action === 'export') {
      const base = JSON.parse(
        latestRecording ??
          mergeRecordingCatalog(rec.catalogJson(), recordedExtra),
      ) as {
        fannyFlow: string;
        flows: Array<Record<string, unknown>>;
      };
      const flow = base.flows[0] ?? {
        id: 'recorded',
        name: 'Recorded flow',
        steps: [],
      };
      if (params.id) flow.id = params.id;
      if (params.name) flow.name = params.name;
      if (params.description) flow.description = params.description;
      if (params.mutates === 'true') flow.mutates = true;
      if (params.tags) {
        try {
          flow.tags = JSON.parse(params.tags) as string[];
        } catch {
          flow.tags = params.tags.split(',').map((t) => t.trim());
        }
      }
      base.flows = [flow];
      const catalog = `${JSON.stringify(base, null, 2)}\n`;
      latestRecording = catalog;
      return {
        ok: true,
        action,
        catalog,
        hasLatest: true,
        steps: Array.isArray(flow.steps) ? flow.steps.length : 0,
      };
    }
    return { ok: false, error: `Unknown recording action "${action}"` };
  };

  const dispatch = async (
    method: BridgeMethod,
    params: Record<string, string> = {},
  ): Promise<Record<string, unknown>> => {
    try {
      switch (method) {
        case 'ping':
          return handlePing();
        case 'outline':
          return handleOutline();
        case 'catalog':
          return handleCatalog();
        case 'step': {
          const next = stepSerial.then(() => runStep(params));
          stepSerial = next.then(
            () => undefined,
            () => undefined,
          );
          return await next;
        }
        case 'run':
          return handleRun(params);
        case 'runAll':
          return handleRunAll(params);
        case 'report':
          return handleReport(params);
        case 'close':
          return handleClose();
        case 'shot':
          return await handleShot();
        case 'recording':
          return handleRecording(params);
        default:
          return {
            ok: false,
            error: `Unknown method "${method as string}"`,
          };
      }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  };

  return {
    dispatch,
    destroy() {
      hud?.destroy();
      recorder?.destroy();
      hud = undefined;
      recorder = undefined;
    },
  };
}

export type McpBridgeHost = ReturnType<typeof createMcpBridgeHost>;

function mergeRecordingCatalog(
  catalogJson: string,
  extra: Array<Record<string, unknown>>,
): string {
  try {
    const parsed = JSON.parse(catalogJson) as {
      fannyFlow: string;
      flows: Array<{ steps?: unknown[] } & Record<string, unknown>>;
    };
    const flow = parsed.flows[0];
    if (flow && extra.length > 0) {
      const steps = Array.isArray(flow.steps) ? [...flow.steps] : [];
      for (const step of extra) steps.push(step);
      flow.steps = steps;
    }
    return `${JSON.stringify(parsed, null, 2)}\n`;
  } catch {
    return catalogJson;
  }
}
