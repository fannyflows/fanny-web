import {
  createHud,
  createRunner,
  type FannyHud,
  type FlowRunResult,
  type PaceTimings,
  type UiFlowPace,
} from '../../../src/index.js';
import { hideLaunchBusy, resolveL10n } from './app.js';
import { askPrompt, confirmPrompt } from './prompt.js';
import {
  fieldDeskCatalog,
  refreshHostCatalog,
  runAllFlows,
} from './catalog.js';
import { isDemoBuild } from './fanny-flag.js';
import { registerFieldDeskActions } from './handlers.js';
import { captureFieldDesk } from './screenshot.js';
import { resetToHome, state } from './state.js';

export type ExampleRunReport = {
  results: FlowRunResult[];
  /** Set when the failed HUD's View results action opened the runner. */
  viewResults?: boolean;
};

let hud: FannyHud | undefined;

/** Short follow/demo timings for e2e; the static demo keeps Flutter timings. */
const E2E_PACE_TIMINGS: Partial<PaceTimings> = {
  highlightLeadInMs: 40,
  highlightFadeOutMs: 20,
  ensureVisibleMs: 0,
  actionDwellMs: 40,
  typeCharIntervalMs: 5,
};

function shortTimings(): Partial<PaceTimings> | undefined {
  if (isDemoBuild()) return undefined;
  return E2E_PACE_TIMINGS;
}

function exampleHud(): FannyHud {
  if (!hud) {
    hud = createHud({
      enabled: true,
      recorder: true,
      pace: state.pace,
      paceControl: true,
      paceTimings: shortTimings(),
    });
  }
  return hud;
}

export function pauseExampleHud(): void {
  exampleHud().pause();
}

export function setExamplePace(pace: UiFlowPace): void {
  state.pace = pace;
  exampleHud().setPace(pace);
}

async function runFlows(ids: string[]): Promise<ExampleRunReport> {
  const overlay = exampleHud();
  overlay.setPace(state.pace);
  try {
    await refreshHostCatalog();
    const catalog = fieldDeskCatalog();
    const runner = createRunner({
      enabled: true,
      catalog,
      pace: () => overlay.pace,
      paceTimings: shortTimings(),
      paceGate: (signal) => overlay.waitPaceGate(signal),
      dom: {
        resolveL10n,
        confirm: (info) => confirmPrompt(info),
        ask: (info) => askPrompt(info),
        captureScreenshot: async () => {
          const shot = await captureFieldDesk();
          return { bytes: shot.bytes, dataUrl: shot.dataUrl };
        },
      },
      hooks: overlay.hooks,
    });
    registerFieldDeskActions(runner, {
      setPace: setExamplePace,
      resetToHome,
    });
    // HUD mounts synchronously before `work` runs. Clear the pill here, as
    // Flutter does once `UiFlowLauncher.isActive` after `launchBatch`.
    const pending = overlay.run(async (signal) => {
      hideLaunchBusy();
      const results: FlowRunResult[] = [];
      const batch = ids.length > 1;
      let passed = 0;
      let viewResults = false;
      for (let index = 0; index < ids.length; index++) {
        const id = ids[index]!;
        if (signal.aborted) break;
        overlay.setBatch(batch ? { index, total: ids.length, passed } : null);
        resetToHome();
        let result = await runner.runFlow(id, { catalog, signal });
        // A failed single flow stays on the HUD. Flutter offers Retry,
        // Continue, Rerun, View results, and Close until the run leaves.
        while (!batch && result.status === 'fail' && !signal.aborted) {
          const action = await overlay.awaitRecovery();
          if (action === 'close') break;
          if (action === 'view') {
            viewResults = true;
            break;
          }
          if (action === 'rerun') {
            resetToHome();
            overlay.prepareResume([]);
            result = await runner.runFlow(id, { catalog, signal });
            continue;
          }
          const failedAt = result.steps.findIndex(
            (step) => step.outcome === 'failed' || step.outcome === 'blocked',
          );
          if (failedAt < 0) break;
          const startIndex = action === 'retry' ? failedAt : failedAt + 1;
          const priorSteps = result.steps.slice(0, startIndex);
          overlay.prepareResume(priorSteps);
          result = await runner.runFlow(id, {
            catalog,
            signal,
            seed: result.seed,
            timestamp: result.timestamp,
            startIndex,
            priorSteps,
          });
        }
        results.push(result);
        if (result.status === 'pass') passed += 1;
        if (signal.aborted || result.status === 'cancelled') break;
      }
      overlay.setBatch(null);
      return { results, viewResults };
    });
    hideLaunchBusy();
    return await pending;
  } catch (error) {
    hideLaunchBusy();
    throw error;
  } finally {
    hideLaunchBusy();
  }
}

export async function runSampleFlows(): Promise<ExampleRunReport> {
  const catalog = fieldDeskCatalog();
  return runFlows(runAllFlows(catalog).map((flow) => flow.id));
}

export async function runFlowIds(ids: string[]): Promise<ExampleRunReport> {
  return runFlows(ids);
}

export function exampleRecorder() {
  return exampleHud().recorder;
}

export function beginExampleRecording(): void {
  exampleHud().beginRecording();
}

export function dismissExampleHud(): void {
  exampleHud().dismiss();
}

export async function runOneFlow(flowId: string): Promise<ExampleRunReport> {
  return runFlows([flowId]);
}
