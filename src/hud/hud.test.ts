import { afterEach, describe, expect, it } from 'vitest';
import { loadCatalog } from '../catalog.js';
import { createRunner } from '../runner/runner.js';
import { createHud } from './hud.js';

afterEach(() => {
  document.body.replaceChildren();
  document.head
    .querySelectorAll('style[data-test-host]')
    .forEach((node) => node.remove());
});

function catalogOf(
  steps: Array<Record<string, unknown>>,
  name = 'Sample flow',
) {
  return loadCatalog({
    flows: [{ id: 'main', name, steps }],
  }).catalog;
}

function shadowOf(): ShadowRoot {
  const host = document.querySelector('[data-fanny-hud]');
  expect(host).toBeTruthy();
  expect(host!.shadowRoot).toBeTruthy();
  return host!.shadowRoot!;
}

describe('createHud', () => {
  it('mounts nothing when the flag is off', () => {
    const hud = createHud({ enabled: false });
    expect(document.querySelector('[data-fanny-hud]')).toBeNull();
    hud.destroy();
  });

  it('stays hidden until a flow runs', async () => {
    const hud = createHud({ enabled: true });
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    expect(host).toBeTruthy();
    expect(host.hidden).toBe(true);

    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    const catalog = catalogOf([{ id: 'ok', name: 'Ok', action: 'test.ok' }]);

    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    expect(host.hidden).toBe(false);
    const result = await pending;
    expect(result.status).toBe('pass');
    hud.destroy();
  });

  it('shows the flow name, current action, status, and step results', async () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      dom: true,
      hooks: hud.hooks,
    });
    const catalog = catalogOf(
      [
        {
          id: 'tap',
          name: 'Tap go',
          action: 'ui.tap',
          params: { identifier: 'go' },
        },
      ],
      'Open notes',
    );

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );

    await expect.poll(() => shadowOf().textContent).toContain('Open notes');
    const root = shadowOf();
    expect(root.textContent).toContain('ui.tap');
    expect(root.querySelector('[data-hud-status]')?.textContent).toMatch(
      /paused|running/i,
    );

    hud.step();
    const result = await pending;
    expect(result.status).toBe('pass');
    expect(shadowOf().textContent).toContain('success');
    hud.destroy();
  });

  it('keeps password values masked in the HUD', async () => {
    document.body.innerHTML = `<input data-testid="password" type="password" />`;
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      dom: true,
      hooks: hud.hooks,
    });
    const catalog = catalogOf([
      {
        id: 'password',
        name: 'Password',
        action: 'ui.enterText',
        params: { identifier: 'password', text: 'secret-pass' },
      },
      { id: 'done', name: 'Done', action: 'test.ok' },
    ]);
    runner.registerAction('test.ok', () => ({ status: 'ok' }));

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    hud.step();
    await expect.poll(() => shadowOf().textContent ?? '').toContain('***');
    expect(shadowOf().textContent).not.toContain('secret-pass');
    hud.resume();
    const result = await pending;
    expect(result.status).toBe('pass');
    expect(shadowOf().textContent).not.toContain('secret-pass');
    hud.destroy();
  });

  it('highlights the current target and clears it after the step', async () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      dom: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.hold', async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return { status: 'ok' };
    });
    const catalog = catalogOf([
      {
        id: 'tap',
        name: 'Tap go',
        action: 'ui.tap',
        params: { identifier: 'go' },
      },
    ]);

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    await expect
      .poll(() => shadowOf().querySelector('[data-hud-highlight]'))
      .toBeTruthy();
    hud.resume();
    await pending;
    const highlight = shadowOf().querySelector(
      '[data-hud-highlight]',
    ) as HTMLElement;
    expect(highlight.hidden).toBe(true);
    hud.destroy();
  });

  it('pauses, steps once, and stops through the runner signal', async () => {
    const hud = createHud({ enabled: true });
    const seen: string[] = [];
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.mark', (params) => {
      seen.push(String(params.id));
      return { status: 'ok' };
    });
    const catalog = catalogOf([
      { id: 'one', name: 'One', action: 'test.mark', params: { id: 'one' } },
      { id: 'two', name: 'Two', action: 'test.mark', params: { id: 'two' } },
      {
        id: 'three',
        name: 'Three',
        action: 'test.mark',
        params: { id: 'three' },
      },
    ]);

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );

    await expect.poll(() => seen).toEqual([]);
    hud.step();
    await expect.poll(() => seen).toEqual(['one']);
    hud.stop();
    const result = await pending;
    expect(result.status).toBe('cancelled');
    expect(seen).toEqual(['one']);
    hud.destroy();
  });

  it('keeps Stop armed across several flows in one run session', async () => {
    const hud = createHud({ enabled: true });
    const seen: string[] = [];
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.mark', (params) => {
      seen.push(String(params.id));
      return { status: 'ok' };
    });
    const first = catalogOf([
      { id: 'one', name: 'One', action: 'test.mark', params: { id: 'one' } },
      { id: 'two', name: 'Two', action: 'test.mark', params: { id: 'two' } },
    ]);
    const second = catalogOf(
      [
        {
          id: 'later',
          name: 'Later',
          action: 'test.mark',
          params: { id: 'later' },
        },
      ],
      'Second flow',
    );

    hud.pause();
    const pending = hud.run(async (signal) => {
      const results = [];
      results.push(await runner.runFlow('main', { catalog: first, signal }));
      if (signal.aborted) return results;
      results.push(await runner.runFlow('main', { catalog: second, signal }));
      return results;
    });

    await expect
      .poll(() => shadowOf().querySelector('[data-hud-action]')?.textContent)
      .toBe('test.mark');
    expect(
      (shadowOf().querySelector('[data-hud-stop]') as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    hud.step();
    await expect.poll(() => seen).toEqual(['one']);
    expect(
      (shadowOf().querySelector('[data-hud-stop]') as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    hud.stop();
    const results = await pending;
    expect(results).toHaveLength(1);
    expect(results[0]!.status).toBe('cancelled');
    expect(seen).toEqual(['one']);
    hud.destroy();
  });

  it('shows Close after a run and dismisses the HUD', async () => {
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    const catalog = catalogOf([{ id: 'ok', name: 'Ok', action: 'test.ok' }]);
    await hud.run((signal) => runner.runFlow('main', { catalog, signal }));

    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const close = shadowOf().querySelector(
      '[data-hud-close]',
    ) as HTMLButtonElement;
    expect(close.hidden).toBe(false);
    expect(close.disabled).toBe(false);
    close.click();
    expect(host.hidden).toBe(true);
    expect(document.documentElement.style.paddingTop).toBe('');
    hud.destroy();
  });

  it('shows a Finished summary for every flow in the run', async () => {
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    runner.registerAction('test.fail', () => {
      throw new Error('boom');
    });
    const first = catalogOf(
      [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
      'First flow',
    );
    const second = catalogOf(
      [
        {
          id: 'miss',
          name: 'Miss',
          action: 'test.fail',
          continueOnFail: true,
        },
        { id: 'ok', name: 'Ok', action: 'test.ok', alwaysRun: true },
      ],
      'Second flow',
    );

    await hud.run(async (signal) => {
      await runner.runFlow('main', { catalog: first, signal });
      await runner.runFlow('main', { catalog: second, signal });
    });

    const root = shadowOf();
    expect(root.querySelector('[data-hud-flow]')?.textContent).toBe('Finished');
    expect(root.querySelector('[data-hud-action]')?.textContent).toBe(
      '2 flows',
    );
    expect(root.querySelector('[data-hud-status]')?.textContent).toBe('pass');
    expect(root.querySelector('[data-hud-action]')?.textContent).not.toBe(
      'test.ok',
    );
    const summary = [...root.querySelectorAll('[data-hud-results] li')].map(
      (li) => li.textContent,
    );
    expect(summary).toEqual([
      'pass · First flow · 1 success',
      'pass · Second flow · 1 success, 1 failed',
    ]);
    hud.destroy();
  });

  it('docks to the bottom on narrow viewports and reserves page space', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({
        matches: String(query).includes('max-width'),
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return false;
        },
      }) as MediaQueryList) as typeof window.matchMedia;

    const hud = createHud({ enabled: true });
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    const catalog = catalogOf([{ id: 'ok', name: 'Ok', action: 'test.ok' }]);
    await hud.run((signal) => runner.runFlow('main', { catalog, signal }));

    expect(host.style.getPropertyValue('top')).toBe('auto');
    expect(host.style.getPropertyValue('bottom')).toContain(
      'safe-area-inset-bottom',
    );
    expect(host.style.getPropertyValue('max-height')).toContain('dvh');
    const steps = shadowOf().querySelector(
      '[data-hud-steps-panel]',
    ) as HTMLElement;
    expect(getComputedStyle(steps).maxHeight).not.toMatch(/vh/);
    expect(host.style.getPropertyValue('right')).toContain(String(8));
    expect(host.style.getPropertyValue('width')).toMatch(/px$/);
    expect(
      Number.parseFloat(host.style.getPropertyValue('width')),
    ).toBeLessThanOrEqual(280);
    expect(document.documentElement.style.paddingBottom).toMatch(/px$/);
    expect(shadowOf().querySelector('[data-hud-flow]')?.textContent).toBe(
      'Sample flow',
    );
    expect(
      (shadowOf().querySelector('[data-hud-details]') as HTMLButtonElement)
        .hidden,
    ).toBe(false);
    hud.destroy();
    expect(document.documentElement.style.paddingBottom).toBe('');
    window.matchMedia = original;
  });

  it('exposes keyboard-focusable pause and stop controls', async () => {
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    const catalog = catalogOf([{ id: 'ok', name: 'Ok', action: 'test.ok' }]);

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    await expect.poll(() => shadowOf().querySelector('button')).toBeTruthy();

    const root = shadowOf();
    const pause = root.querySelector('[data-hud-pause]') as HTMLButtonElement;
    const stop = root.querySelector('[data-hud-stop]') as HTMLButtonElement;
    expect(root.querySelector('[data-hud-step]')).toBeNull();
    expect(pause.tabIndex).toBeGreaterThanOrEqual(0);
    expect(stop.tabIndex).toBeGreaterThanOrEqual(0);
    expect(pause.getAttribute('aria-label')).toMatch(/pause|resume/i);
    expect(stop.getAttribute('aria-label')).toMatch(/stop/i);

    pause.focus();
    expect(pause.matches(':focus') || root.activeElement === pause).toBe(true);
    hud.resume();
    await pending;
    hud.destroy();
  });

  it('does not leak styles to or from the host page', async () => {
    const pageStyle = document.createElement('style');
    pageStyle.dataset.testHost = '1';
    pageStyle.textContent =
      'button { color: rgb(255, 0, 0); } [data-fanny-hud] { display: none; }';
    document.head.append(pageStyle);

    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.ok', () => ({ status: 'ok' }));
    const catalog = catalogOf([{ id: 'ok', name: 'Ok', action: 'test.ok' }]);
    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    await expect.poll(() => shadowOf().querySelector('button')).toBeTruthy();

    expect(
      document.head.querySelector('style:not([data-test-host])'),
    ).toBeNull();
    expect(shadowOf().querySelector('style')?.textContent).toContain('.shell');
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    expect(host.style.getPropertyValue('display')).toBe('block');

    hud.resume();
    await pending;
    hud.destroy();
    expect(document.querySelector('[data-fanny-hud]')).toBeNull();
  });

  it('records taps and typing, and masks password values', async () => {
    document.body.innerHTML = `
      <input data-testid="email" />
      <input data-testid="password" type="password" />
      <button data-testid="sign-in" type="button">Sign in</button>
    `;
    const hud = createHud({ enabled: true, recorder: true });
    const root = shadowOf();
    (root.querySelector('[data-hud-record]') as HTMLButtonElement).click();

    const email = document.querySelector(
      '[data-testid="email"]',
    ) as HTMLInputElement;
    email.value = 'reader@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    const password = document.querySelector(
      '[data-testid="password"]',
    ) as HTMLInputElement;
    password.value = 'secret-pass';
    password.dispatchEvent(new Event('input', { bubbles: true }));
    (
      document.querySelector('[data-testid="sign-in"]') as HTMLButtonElement
    ).click();

    const json = (root.querySelector('[data-hud-json]') as HTMLTextAreaElement)
      .value;
    expect(json).toContain('"action": "ui.enterText"');
    expect(json).toContain('"identifier": "email"');
    expect(json).toContain('"text": "reader@example.com"');
    expect(json).toContain('"text": "***"');
    expect(json).not.toContain('secret-pass');
    expect(json).toContain('"action": "ui.tap"');
    expect(json).toContain('"identifier": "sign-in"');
    const catalog = loadCatalog(JSON.parse(json)).catalog;
    expect(catalog.flows[0]!.steps).toHaveLength(3);
    hud.destroy();
  });

  it('suggests waitFor steps for elements that appear after an action', async () => {
    document.body.innerHTML = `
      <button data-testid="open" type="button">Open</button>
    `;
    document
      .querySelector('[data-testid="open"]')!
      .addEventListener('click', () => {
        const banner = document.createElement('p');
        banner.dataset.testid = 'ready';
        banner.textContent = 'Ready';
        document.body.append(banner);
      });
    const hud = createHud({ enabled: true, recorder: true });
    const root = shadowOf();
    (root.querySelector('[data-hud-record]') as HTMLButtonElement).click();
    (
      document.querySelector('[data-testid="open"]') as HTMLButtonElement
    ).click();
    await expect
      .poll(() => root.querySelector('[data-hud-suggestions]')?.textContent)
      .toContain('ready');
    (root.querySelector('[data-hud-accept]') as HTMLButtonElement).click();
    const json = (root.querySelector('[data-hud-json]') as HTMLTextAreaElement)
      .value;
    expect(json).toContain('"action": "ui.waitFor"');
    expect(json).toContain('"identifier": "ready"');
    hud.destroy();
  });

  it('Tools lists Inspect, Accessibility X-Ray, Pace, and Ghost finger', () => {
    const hud = createHud({ enabled: true, paceControl: true });
    const host = document.querySelector('[data-fanny-hud]') as HTMLElement;
    host.hidden = false;
    const root = shadowOf();
    (root.querySelector('[data-hud-tools]') as HTMLButtonElement).click();
    const panel = root.querySelector('[data-hud-tools-panel]') as HTMLElement;
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain('Inspect finders');
    expect(panel.textContent).toContain('Accessibility X-Ray');
    expect(panel.textContent).toContain('Pace');
    expect(panel.textContent).toContain('Ghost finger');
    expect(root.querySelector('[data-hud-inspect-toggle]')).toBeTruthy();
    expect(root.querySelector('[data-hud-a11y-toggle]')).toBeTruthy();
    expect(root.querySelector('[data-hud-ghost]')).toBeTruthy();
    hud.destroy();
  });

  it('shows a pace switch and demo narration for caption', async () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const hud = createHud({
      enabled: true,
      pace: 'demo',
      paceControl: true,
      paceTimings: {
        highlightLeadInMs: 20,
        highlightFadeOutMs: 0,
        ensureVisibleMs: 0,
        actionDwellMs: 0,
        typeCharIntervalMs: 0,
      },
    });
    const runner = createRunner({
      enabled: true,
      pace: () => hud.pace,
      paceTimings: {
        highlightLeadInMs: 20,
        highlightFadeOutMs: 0,
        ensureVisibleMs: 0,
        actionDwellMs: 0,
        typeCharIntervalMs: 0,
      },
      paceGate: (signal) => hud.waitPaceGate(signal),
      dom: true,
      hooks: hud.hooks,
    });
    const catalog = catalogOf([
      {
        id: 'tap',
        name: 'Tap go',
        caption: 'Press Go',
        action: 'ui.tap',
        params: { identifier: 'go' },
      },
    ]);

    hud.pause();
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    const root = shadowOf();
    expect(root.querySelector('[data-hud-pace]')).toBeTruthy();
    expect(root.textContent).toContain('Follow');
    expect(root.textContent).toContain('Fast');
    expect(root.textContent).toContain('Demo');
    await expect
      .poll(() => document.querySelector('[data-fanny-narration]')?.textContent)
      .toContain('Press Go');
    const narration = document.querySelector(
      '[data-fanny-narration]',
    ) as HTMLElement;
    expect(narration.style.getPropertyValue('display')).not.toBe('none');
    hud.resume();
    await pending;
    expect(narration.textContent ?? '').toBe('');
    expect(narration.style.getPropertyValue('display')).toBe('none');
    hud.destroy();
  });

  it('keeps empty narration display:none despite all:initial chrome', () => {
    const hud = createHud({ enabled: true, recorder: true });
    const narration = document.querySelector(
      '[data-fanny-narration]',
    ) as HTMLElement;
    expect(narration.hidden).toBe(true);
    expect(narration.textContent).toBe('');
    expect(narration.style.getPropertyValue('display')).toBe('none');
    expect(narration.getBoundingClientRect().height).toBe(0);
    hud.destroy();
  });

  it('waits the highlight lead-in and aborts it on stop', async () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const hud = createHud({
      enabled: true,
      pace: 'follow',
      paceTimings: {
        highlightLeadInMs: 200,
        highlightFadeOutMs: 0,
        ensureVisibleMs: 0,
        actionDwellMs: 0,
        typeCharIntervalMs: 0,
      },
    });
    const runner = createRunner({
      enabled: true,
      pace: () => hud.pace,
      paceTimings: {
        highlightLeadInMs: 200,
        highlightFadeOutMs: 0,
        ensureVisibleMs: 0,
        actionDwellMs: 0,
        typeCharIntervalMs: 0,
      },
      paceGate: (signal) => hud.waitPaceGate(signal),
      dom: true,
      hooks: hud.hooks,
    });
    const catalog = catalogOf([
      {
        id: 'tap',
        name: 'Tap go',
        action: 'ui.tap',
        params: { identifier: 'go' },
      },
    ]);
    const pending = hud.run((signal) =>
      runner.runFlow('main', { catalog, signal }),
    );
    await expect
      .poll(() =>
        shadowOf()
          .querySelector('[data-hud-highlight]')
          ?.hasAttribute('hidden'),
      )
      .toBe(false);
    hud.stop();
    const result = await pending;
    expect(result.status).toBe('cancelled');
    hud.destroy();
  });

  it('offers Retry step, View results, and Close after a failure', async () => {
    const hud = createHud({ enabled: true });
    const runner = createRunner({
      enabled: true,
      hooks: hud.hooks,
    });
    runner.registerAction('test.fail', () => {
      throw new Error('boom');
    });
    const catalog = catalogOf([
      { id: 'bad', name: 'Bad', action: 'test.fail' },
    ]);
    const pending = hud.run(async (signal) => {
      const result = await runner.runFlow('main', { catalog, signal });
      const action = await hud.awaitRecovery();
      return { result, action };
    });
    await expect
      .poll(
        () =>
          (
            shadowOf().querySelector(
              '[data-hud-retry]',
            ) as HTMLButtonElement | null
          )?.hidden,
      )
      .toBe(false);
    expect(shadowOf().textContent).toContain('Failed at 1');
    expect(
      (shadowOf().querySelector('[data-hud-view]') as HTMLButtonElement).hidden,
    ).toBe(false);
    (shadowOf().querySelector('[data-hud-more]') as HTMLButtonElement).click();
    expect(
      (shadowOf().querySelector('[data-hud-more-menu]') as HTMLElement).hidden,
    ).toBe(false);
    (
      shadowOf().querySelector('[data-hud-more-close]') as HTMLButtonElement
    ).click();
    const done = await pending;
    expect(done.result.status).toBe('fail');
    expect(done.action).toBe('close');
    hud.destroy();
  });
});
