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
  if (!document.querySelector('[data-testid="demo-intro"]')) {
    const intro = document.createElement('section');
    intro.className = 'demo-intro';
    intro.dataset.testid = 'demo-intro';
    const heading = document.createElement('h1');
    heading.textContent = 'Fanny Web demo';
    const lead = document.createElement('p');
    lead.textContent =
      'This page runs Fanny Flow Format sample flows in the browser, with the run HUD turned on.';
    const how = document.createElement('p');
    how.textContent =
      'Field desk opens in dark mode and Follow pace. Use Watch Fanny work, or add ?fanny=0 to view the page with Fanny off.';
    intro.append(heading, lead, how);
    root.before(intro);
  }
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
