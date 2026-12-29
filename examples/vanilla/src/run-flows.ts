import {
  createHud,
  createRunner,
  type FannyHud,
  type FlowRunResult,
  type PaceTimings,
  type UiFlowPace,
} from '../../../src/index.js';
import { hideLaunchBusy, resolveL10n } from './app.js';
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
      for (const id of ids) {
        if (signal.aborted) break;
        resetToHome();
        const result = await runner.runFlow(id, { catalog, signal });
        results.push(result);
        if (signal.aborted || result.status === 'cancelled') break;
      }
      return { results };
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

export async function runOneFlow(flowId: string): Promise<ExampleRunReport> {
  return runFlows([flowId]);
}
