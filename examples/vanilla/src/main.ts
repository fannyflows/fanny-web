import { createFlowRunnerPage } from '../../../src/index.js';
import {
  mountApp,
  setBreakFlowHandler,
  setLaunchBusy,
  setRunAllHandler,
  setWatchHandler,
} from './app.js';
import { fieldDeskCatalog } from './catalog.js';
import { isDemoBuild, isFannyEnabled } from './fanny-flag.js';
import type { ExampleRunReport } from './run-flows.js';
import { state, subscribe } from './state.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');
mountApp(root);

if (isDemoBuild()) {
  document.title = 'Fanny Web demo – run UI flows in the browser';
}

declare global {
  interface Window {
    fannyExample?: {
      runAll: () => Promise<ExampleRunReport>;
      runFlow: (flowId: string) => Promise<ExampleRunReport>;
      pause: () => void;
      setPace: (pace: 'follow' | 'fast' | 'demo') => void;
    };
  }
}

if (isFannyEnabled()) {
  const start = async () => {
    const {
      runSampleFlows,
      runOneFlow,
      runFlowIds,
      pauseExampleHud,
      setExamplePace,
      exampleRecorder,
    } = await import('./run-flows.js');
    window.fannyExample = {
      runAll: runSampleFlows,
      runFlow: runOneFlow,
      pause: pauseExampleHud,
      setPace: setExamplePace,
    };
    const runnerPage = createFlowRunnerPage({
      enabled: true,
      flows: () =>
        fieldDeskCatalog().flows.map((flow) => ({
          id: flow.id,
          name: flow.name,
          description: flow.description,
          domain: flow.domain,
          layer: flow.layer,
          mutates: flow.mutates,
          excludeFromRunAll: flow.excludeFromRunAll,
          hidden: flow.hidden,
          host: flow.id === 'host_smoke' || flow.name.includes('host'),
          steps: flow.steps.map((step) => ({
            name: step.name,
            group: step.group,
          })),
        })),
      onRun: (ids) => {
        void runFlowIds(ids);
      },
      onRecord: () => {
        exampleRecorder()?.start();
      },
    });
    setWatchHandler(() => {
      setExamplePace('follow');
      void runSampleFlows().finally(() => setLaunchBusy(false));
    });
    setRunAllHandler(() => {
      runnerPage.open();
    });
    setBreakFlowHandler((flowId) => {
      setExamplePace('follow');
      void runOneFlow(flowId);
    });
    let pace = state.pace;
    subscribe(() => {
      if (state.pace === pace) return;
      pace = state.pace;
      setExamplePace(state.pace);
    });
    const { bootMcpBridge } = await import('./mcp-bridge-boot.js');
    await bootMcpBridge();
  };
  void start();
}
