import {
  mountApp,
  setBreakFlowHandler,
  setRunAllHandler,
  setWatchHandler,
} from './app.js';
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
    const { runSampleFlows, runOneFlow, pauseExampleHud, setExamplePace } =
      await import('./run-flows.js');
    window.fannyExample = {
      runAll: runSampleFlows,
      runFlow: runOneFlow,
      pause: pauseExampleHud,
      setPace: setExamplePace,
    };
    setWatchHandler(() => {
      setExamplePace('follow');
      void runSampleFlows();
    });
    setRunAllHandler(() => {
      void runSampleFlows();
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
