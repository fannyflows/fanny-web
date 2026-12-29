import { createFlowRunnerPage } from '../../../src/index.js';
import {
  hideLaunchBusy,
  mountApp,
  setBreakFlowHandler,
  setRunAllHandler,
  setWatchHandler,
  showLaunchBusy,
} from './app.js';
import {
  fieldDeskCatalog,
  hostFlowIds,
  refreshHostCatalog,
} from './catalog.js';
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
    const catalogReady = refreshHostCatalog();
    const runnerPage = createFlowRunnerPage({
      enabled: true,
      flows: () => {
        const hostIds = hostFlowIds();
        return fieldDeskCatalog().flows.map((flow) => ({
          id: flow.id,
          name: flow.name,
          description: flow.description,
          domain: flow.domain,
          layer: flow.layer,
          mutates: flow.mutates,
          excludeFromRunAll: flow.excludeFromRunAll,
          hidden: flow.hidden,
          host: hostIds.has(flow.id),
          steps: flow.steps.map((step) => ({
            name: step.name,
            group: step.group,
          })),
        }));
      },
      onRun: (ids) => {
        void runFlowIds(ids);
      },
      onRecord: () => {
        exampleRecorder()?.start();
      },
    });
    setWatchHandler(() => {
      showLaunchBusy();
      setExamplePace('follow');
      void runSampleFlows().finally(() => hideLaunchBusy());
    });
    setRunAllHandler(() => {
      hideLaunchBusy();
      void catalogReady.then(() => runnerPage.open());
    });
    setBreakFlowHandler((flowId) => {
      showLaunchBusy();
      setExamplePace('follow');
      void runOneFlow(flowId).finally(() => hideLaunchBusy());
    });
    let pace = state.pace;
    subscribe(() => {
      if (state.pace === pace) return;
      pace = state.pace;
      setExamplePace(state.pace);
    });
    await catalogReady;
    const { installPlaywrightHost } = await import('./playwright-host.js');
    installPlaywrightHost();
    const { bootMcpBridge } = await import('./mcp-bridge-boot.js');
    await bootMcpBridge();
  };
  void start();
}
