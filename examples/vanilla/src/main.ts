import { mountApp } from './app.js';
import { isDemoBuild, isFannyEnabled } from './fanny-flag.js';
import type { ExampleRunReport } from './run-flows.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');
mountApp(root);

if (isDemoBuild()) {
  document.title = 'Fanny Web demo – run UI flows in the browser';
  // Demo build injects the intro into index.html so crawlers can read it.
  // Keep a JS fallback for any build that skipped the HTML transform.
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
      'Tap Run sample flows. The demo starts in Demo pace so each step is easy to follow, with a short caption under the page. Use Follow, Fast, or Demo on the HUD to change the pace. Pause, Step, and Stop work while a flow is running; Stop ends the whole batch. When the batch finishes, the HUD shows a Finished summary. Close hides it. Add ?fanny=0 to the address to view the page with Fanny off.';
    intro.append(heading, lead, how);
    root.before(intro);
  }
}

declare global {
  interface Window {
    fannyExample?: {
      runAll: () => Promise<ExampleRunReport>;
      pause: () => void;
      setPace: (pace: 'follow' | 'fast' | 'demo') => void;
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
    const { runSampleFlows, pauseExampleHud, setExamplePace } =
      await import('./run-flows.js');
    window.fannyExample = {
      runAll: runSampleFlows,
      pause: pauseExampleHud,
      setPace: setExamplePace,
    };
    button.addEventListener('click', () => {
      void runSampleFlows();
    });
  };
  void start();
}
