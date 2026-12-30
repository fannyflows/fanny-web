import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from '../catalog.js';
import type { FlowRunResult } from '../runner/types.js';
import {
  createFlowRunnerPage,
  type FlowRunnerListItem,
} from './runner-page.js';

afterEach(() => {
  document.body.replaceChildren();
});

const flows: FlowRunnerListItem[] = [
  {
    id: 'smoke',
    name: 'Smoke',
    description: 'Sign in and read the counter',
    domain: 'general',
    layer: 'ui',
  },
  {
    id: 'ask_for_note',
    name: 'Ask for note',
    description: 'Manual prompt',
    domain: 'board',
    layer: 'ui',
    excludeFromRunAll: true,
  },
  {
    id: 'sign_in',
    name: 'Sign in',
    description: 'Hidden helper',
    domain: 'auth',
    layer: 'ui',
    hidden: true,
  },
];

function shadowOf(): ShadowRoot {
  const host = document.querySelector('[data-fanny-runner]');
  expect(host).toBeTruthy();
  return host!.shadowRoot!;
}

describe('createFlowRunnerPage', () => {
  it('mounts nothing when the flag is off', () => {
    const page = createFlowRunnerPage({
      enabled: false,
      flows: () => flows,
      onRun: () => {},
    });
    expect(document.querySelector('[data-fanny-runner]')).toBeNull();
    page.open();
    expect(document.querySelector('[data-fanny-runner]')).toBeNull();
  });

  it('opens the Fanny list with search, Record, filters, and Run All', () => {
    const onRun = vi.fn();
    const page = createFlowRunnerPage({
      enabled: true,
      flows: () => flows,
      onRun,
    });
    const root = shadowOf();
    const host = document.querySelector('[data-fanny-runner]') as HTMLElement;
    expect(host.hidden).toBe(true);
    page.open();
    expect(host.hidden).toBe(false);
    expect(root.textContent).toContain('Fanny');
    expect(root.querySelector('[data-runner-record]')?.textContent).toContain(
      'Record',
    );
    expect(root.querySelector('[data-runner-run-all]')?.textContent).toContain(
      'Run All (1)',
    );
    expect(root.textContent).toContain('Select a flow · 2 available');
    expect(root.textContent).toContain('1 of 2 selected · 1 Manual');
    expect(root.querySelector('[data-flow="smoke"]')).toBeTruthy();
    expect(root.querySelector('[data-flow="sign_in"]')).toBeNull();
    (root.querySelector('[data-runner-run-all]') as HTMLButtonElement).click();
    expect(onRun).toHaveBeenCalledWith(['smoke']);
    page.destroy();
  });

  it('downloads a Cucumber file from the Run All summary', () => {
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'smoke',
          name: 'Smoke',
          steps: [{ id: 'tap', name: 'Tap', action: 'app.ping' }],
        },
      ],
    });
    const run: FlowRunResult = {
      status: 'pass',
      flow: catalog.flows[0]!,
      seed: 1,
      timestamp: '1',
      durationMs: 40,
      vars: {},
      steps: [
        {
          stepId: 'tap',
          stepName: 'Tap',
          action: 'app.ping',
          outcome: 'success',
          result: {},
          extracted: {},
          resolvedParams: {},
          durationMs: 40,
          attempt: 0,
        },
      ],
    };
    const downloads: string[] = [];
    const createObjectURL = vi.fn(() => 'blob:cucumber');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function mockClick(this: HTMLAnchorElement) {
        downloads.push(this.download);
      });

    const page = createFlowRunnerPage({
      enabled: true,
      flows: () => flows,
      onRun: () => {},
    });
    page.open();
    page.showRunAllSummary({
      results: [
        {
          id: 'smoke',
          name: 'Smoke',
          outcome: 'passed',
          stepTotal: 1,
          durationMs: 40,
        },
      ],
      elapsedMs: 40,
      total: 1,
      runs: [run],
    });
    const root = shadowOf();
    const button = root.querySelector(
      '[data-runner-summary-export]',
    ) as HTMLButtonElement;
    expect(button.textContent).toBe('Export Cucumber');
    button.click();
    expect(downloads[0]).toMatch(/^fanny-run-all-\d{8}-\d{6}\.ndjson$/);
    expect(createObjectURL).toHaveBeenCalled();
    click.mockRestore();
    page.destroy();
  });
});
