import { createFlowRunnerPage } from '../../../src/index.js';
import type { FlowRunResult } from '../../../src/index.js';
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
  document.title = 'Fanny Web demo – Field desk for non-Flutter web apps';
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

function outcomeOf(result: FlowRunResult): 'passed' | 'failed' | 'stopped' {
  if (result.status === 'pass') return 'passed';
  if (result.status === 'cancelled') return 'stopped';
  return 'failed';
}

if (isFannyEnabled()) {
  const start = async () => {
    const {
      runSampleFlows,
      runOneFlow,
      runFlowIds,
      pauseExampleHud,
      setExamplePace,
      beginExampleRecording,
      dismissExampleHud,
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
        if (history.state?.route === 'runner') {
          history.replaceState(
            { route: state.signedIn ? 'shell' : 'login' },
            '',
          );
        }
        void finishRun(ids, () => runFlowIds(ids));
      },
      onRecord: () => {
        beginExampleRecording();
      },
    });

    const openRunner = () => {
      if (history.state?.route !== 'runner') {
        history.pushState({ route: 'runner' }, '');
      }
      runnerPage.open();
    };

    const finishRun = async (
      ids: string[],
      run: () => Promise<ExampleRunReport>,
    ) => {
      const started = Date.now();
      const report = await run();
      const catalog = fieldDeskCatalog();
      const rows = report.results.map((result) => {
        const flow = catalog.flows.find((item) => item.id === result.flow.id);
        const failed = result.steps.find((step) => step.outcome === 'failed');
        return {
          id: result.flow.id,
          name: flow?.name ?? result.flow.name,
          outcome: outcomeOf(result),
          stepTotal: result.steps.length,
          failedStepName: failed?.stepName,
          message: failed?.error ?? result.error,
          durationMs: result.durationMs,
        };
      });
      runnerPage.recordResults(rows);
      const single = ids.length === 1;
      const failed = report.results.some((result) => result.status === 'fail');
      // Flutter keeps the HUD only while a failed single flow is waiting.
      // Close leaves the app. View results reopens that flow. A pass, a
      // stop, and every batch return to the runner with the summary.
      if (report.viewResults && single) {
        dismissExampleHud();
        openRunner();
        runnerPage.showFlow(ids[0]!);
        return;
      }
      if (!single || !failed) {
        dismissExampleHud();
        openRunner();
        runnerPage.showRunAllSummary({
          results: rows,
          elapsedMs: Date.now() - started,
          total: ids.length,
          runs: report.results,
          stoppedAfter:
            report.results.length < ids.length
              ? report.results.length
              : undefined,
        });
      }
    };

    setWatchHandler(() => {
      showLaunchBusy();
      setExamplePace('follow');
      void finishRun(
        fieldDeskCatalog()
          .flows.filter((flow) => !flow.hidden && !flow.excludeFromRunAll)
          .map((flow) => flow.id),
        () => runSampleFlows(),
      ).finally(() => hideLaunchBusy());
    });
    setRunAllHandler(() => {
      hideLaunchBusy();
      void catalogReady.then(() => openRunner());
    });
    setBreakFlowHandler((flowId) => {
      showLaunchBusy();
      setExamplePace('follow');
      void finishRun([flowId], () => runOneFlow(flowId)).finally(() =>
        hideLaunchBusy(),
      );
    });
    window.addEventListener('popstate', () => {
      const host = document.querySelector(
        '[data-fanny-runner]',
      ) as HTMLElement | null;
      if (host && !host.hidden && history.state?.route !== 'runner') {
        runnerPage.close();
      }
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
