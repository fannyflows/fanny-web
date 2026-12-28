import { mountApp } from './app.js';
import { isFannyEnabled } from './fanny-flag.js';
import type { ExampleRunReport } from './run-flows.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');
mountApp(root);

declare global {
  interface Window {
    fannyExample?: {
      runAll: () => Promise<ExampleRunReport>;
      pause: () => void;
    };
  }
}

if (isFannyEnabled()) {
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar fanny-bar';
  toolbar.dataset.testid = 'fanny-toolbar';
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.testid = 'run-flows';
  button.textContent = 'Run sample flows';
  toolbar.append(button);
  document.body.append(toolbar);

  const start = async () => {
    const { runSampleFlows, pauseExampleHud } = await import('./run-flows.js');
    window.fannyExample = { runAll: runSampleFlows, pause: pauseExampleHud };
    button.addEventListener('click', () => {
      void runSampleFlows();
    });
  };
  void start();
}
