import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from '../catalog.js';
import { createRunner } from '../runner/runner.js';
import { createDomDriver } from './driver.js';
import { findElements } from './find.js';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('DOM finders', () => {
  it('finds a control by extensions.web.role and accessible name', async () => {
    document.body.innerHTML = `
      <button type="button">Cancel</button>
      <button type="button">Save</button>
      <a href="#save">Save</a>
    `;
    let clicked = '';
    document.querySelectorAll('button')[1]!.addEventListener('click', () => {
      clicked = 'save';
    });
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { label: 'Save' },
              extensions: { web: { role: 'button' } },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(clicked).toBe('save');
  });

  it('lets extensions.web.selector win over role', async () => {
    document.body.innerHTML = `
      <button type="button" id="css">Wrong</button>
      <button type="button">Save</button>
    `;
    let clicked = '';
    document.getElementById('css')!.addEventListener('click', () => {
      clicked = 'css';
    });
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { label: 'Save' },
              extensions: { web: { selector: '#css', role: 'button' } },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(clicked).toBe('css');
  });

  it('does not match a role locator with a different accessible name', () => {
    document.body.innerHTML = `<button type="button">Save</button>`;
    const found = findElements(
      { label: 'Cancel' },
      { root: document, role: 'button' },
    );
    expect(found.matches).toEqual([]);
  });

  it('prefers extensions.web.selector over text', async () => {
    document.body.innerHTML = `
      <button id="css">Wrong</button>
      <button>Go</button>
    `;
    let clicked = '';
    document.getElementById('css')!.addEventListener('click', () => {
      clicked = 'css';
    });
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { text: 'Go' },
              extensions: { web: { selector: '#css' } },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(clicked).toBe('css');
  });

  it('matches identifier with a custom test id attribute', () => {
    document.body.innerHTML = `<button data-qa="save">Save</button>`;
    const found = findElements(
      { identifier: 'save' },
      { root: document, testIdAttribute: 'data-qa' },
    );
    expect(found.picked?.textContent).toBe('Save');
  });

  it('finds nodes inside open shadow roots', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<button data-testid="inner">Inner</button>`;
    const found = findElements(
      { identifier: 'inner' },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(found.picked?.textContent).toBe('Inner');
  });

  it('treats a zero-size box as not visible when layout is present', () => {
    document.body.innerHTML = `<button data-testid="flat">Flat</button>`;
    const button = document.querySelector('button')!;
    const sized = {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 40,
      right: 80,
      width: 80,
      height: 40,
      toJSON() {
        return {};
      },
    } as DOMRect;
    const flat = { ...sized, width: 80, height: 0, bottom: 0 } as DOMRect;
    vi.spyOn(document.body, 'getBoundingClientRect').mockReturnValue(sized);
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(flat);
    const found = findElements(
      { identifier: 'flat', visible: true },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(found.matches).toEqual([]);
  });

  it('reports Flutter-only finders as unsupported', async () => {
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { type: 'AppButton' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('fail');
    expect(result.error).toMatch(/unsupported/i);
    expect(result.error).toMatch(/type/);
    expect(result.steps[0]!.result.status).toBe('unsupported');
  });

  it('finds a control by Flutter key on data-testid', () => {
    document.body.innerHTML = `<button data-testid="save">Save</button>`;
    const found = findElements(
      { key: 'save' },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(found.picked?.textContent).toBe('Save');
  });

  it('scopes a finder with withinKey', () => {
    document.body.innerHTML = `
      <div data-testid="laneOpen"><button data-testid="jobBoiler">Boiler</button></div>
      <div data-testid="laneDone"></div>
    `;
    const found = findElements(
      { key: 'jobBoiler', withinKey: 'laneOpen' },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(found.picked?.textContent).toBe('Boiler');
    const missed = findElements(
      { key: 'jobBoiler', withinKey: 'laneDone' },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(missed.matches).toEqual([]);
  });

  it('finds a control by data-icon', () => {
    document.body.innerHTML = `<button data-icon="star" aria-label="Star">★</button>`;
    const found = findElements(
      { icon: 'star' },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(found.picked?.getAttribute('data-icon')).toBe('star');
  });
});

describe('DOM actions', () => {
  it('fires input and change for enterText', async () => {
    document.body.innerHTML = `<input data-testid="email" />`;
    const input = document.querySelector('input')!;
    const events: string[] = [];
    input.addEventListener('input', () => events.push('input'));
    input.addEventListener('change', () => events.push('change'));
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'type',
              name: 'Type',
              action: 'ui.enterText',
              params: { identifier: 'email', text: 'a@b.c' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(input.value).toBe('a@b.c');
    expect(events).toEqual(['input', 'change']);
  });

  it('types character by character in demo pace', async () => {
    document.body.innerHTML = `<input data-testid="email" />`;
    const input = document.querySelector('input') as HTMLInputElement;
    const values: string[] = [];
    input.addEventListener('input', () => values.push(input.value));
    const runner = createRunner({
      enabled: true,
      pace: 'demo',
      paceTimings: {
        typeCharIntervalMs: 5,
        actionDwellMs: 0,
        highlightLeadInMs: 0,
        ensureVisibleMs: 0,
      },
      dom: true,
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'type',
              name: 'Type',
              action: 'ui.enterText',
              params: { identifier: 'email', text: 'ab' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(values).toEqual(['a', 'ab']);
    expect(input.value).toBe('ab');
  });

  it('aborts mid-typing when the signal fires', async () => {
    document.body.innerHTML = `<input data-testid="email" />`;
    const controller = new AbortController();
    const runner = createRunner({
      enabled: true,
      pace: 'demo',
      paceTimings: {
        typeCharIntervalMs: 30,
        actionDwellMs: 0,
        highlightLeadInMs: 0,
        ensureVisibleMs: 0,
      },
      dom: true,
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'type',
              name: 'Type',
              action: 'ui.enterText',
              params: { identifier: 'email', text: 'abcdefghij' },
            },
          ],
        },
      ],
    });
    const pending = runner.runFlow('main', {
      catalog,
      signal: controller.signal,
    });
    await new Promise((r) => setTimeout(r, 55));
    controller.abort();
    const result = await pending;
    expect(result.status).toBe('cancelled');
    const value = (document.querySelector('input') as HTMLInputElement).value;
    expect(value.length).toBeLessThan(10);
  });

  it('masks password values in results and hooks', async () => {
    document.body.innerHTML = `<input data-testid="pw" type="password" />`;
    const seen: string[] = [];
    const runner = createRunner({
      enabled: true,
      dom: true,
      hooks: {
        onStepEnd: (e) => {
          seen.push(JSON.stringify(e.result));
        },
      },
    });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'type',
              name: 'Type',
              action: 'ui.enterText',
              params: { identifier: 'pw', text: 's3cret' },
              extract: { typed: 'text' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(result.steps[0]!.result.text).toBe('***');
    expect(result.steps[0]!.resolvedParams.text).toBe('***');
    expect(result.vars.typed).toBe('***');
    expect(seen.join('\n')).not.toContain('s3cret');
    expect((document.querySelector('input') as HTMLInputElement).value).toBe(
      's3cret',
    );
  });

  it('hideKeyboard blurs the active element', async () => {
    document.body.innerHTML = `<input data-testid="field" />`;
    const input = document.querySelector('input')!;
    input.focus();
    expect(document.activeElement).toBe(input);
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'hide', name: 'Hide', action: 'ui.hideKeyboard' }],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(document.activeElement).not.toBe(input);
  });

  it('back calls history.back', async () => {
    const spy = vi.spyOn(history, 'back').mockImplementation(() => {});
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'back', name: 'Back', action: 'ui.back' }],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('when.visible skips when the finder is missing', async () => {
    document.body.innerHTML = `<p>Hello</p>`;
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'gated',
              name: 'Gated',
              action: 'ui.waitFor',
              params: { text: 'Hello' },
              when: { visible: { text: 'Nope' }, timeoutSeconds: 0 },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.steps[0]!.outcome).toBe('skipped');
  });

  it('when timeoutSeconds defaults to a single check', async () => {
    document.body.innerHTML = `<p>Hello</p>`;
    const runner = createRunner({ enabled: true, dom: true });
    const started = Date.now();
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'gated',
              name: 'Gated',
              action: 'ui.waitFor',
              params: { text: 'Hello' },
              when: { visible: { text: 'Missing' } },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.steps[0]!.outcome).toBe('skipped');
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('repeat.whileVisible allows zero iterations and treats max as success', async () => {
    document.body.innerHTML = `<button id="go">Go</button>`;
    let taps = 0;
    document.getElementById('go')!.addEventListener('click', () => {
      taps++;
    });
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'none',
              name: 'None',
              action: 'ui.tap',
              params: { text: 'Go' },
              repeat: { whileVisible: { text: 'Absent' } },
            },
            {
              id: 'cap',
              name: 'Cap',
              action: 'ui.tap',
              params: { text: 'Go' },
              repeat: { whileVisible: { text: 'Go' }, max: 2 },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(result.steps[0]!.result.iterations).toBe(0);
    expect(result.steps[1]!.result.iterations).toBe(2);
    expect(taps).toBe(2);
  });

  it('treats params.text on enterText as the value to type', async () => {
    document.body.innerHTML = `
      <label>Email
        <input data-testid="email" placeholder="Email" />
      </label>
    `;
    const input = document.querySelector('input')!;
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'type',
              name: 'Type',
              action: 'ui.enterText',
              params: { identifier: 'email', text: 'typed-value' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(input.value).toBe('typed-value');
  });

  it('selects a native option by visible text', async () => {
    document.body.innerHTML = `
      <select data-testid="siteField">
        <option>Oak St</option>
        <option>Mill Lane</option>
      </select>
    `;
    const select = document.querySelector('select')!;
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'pick',
              name: 'Pick',
              action: 'ui.selectOption',
              params: { key: 'siteField', text: 'Mill Lane' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(select.value).toBe('Mill Lane');
  });

  it('confirms an open dialog with the primary button', async () => {
    document.body.innerHTML = `
      <div role="dialog">
        <button data-dialog-button="secondary">Cancel</button>
        <button data-dialog-button="primary">Confirm</button>
      </div>
    `;
    let confirmed = false;
    document
      .querySelector('[data-dialog-button="primary"]')!
      .addEventListener('click', () => {
        confirmed = true;
      });
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'confirm',
              name: 'Confirm',
              action: 'ui.confirmDialog',
              params: {
                dialogType: 'AppDialog',
                primaryType: 'AppPrimaryButton',
                button: 'primary',
              },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(confirmed).toBe(true);
  });

  it('returns unsupported when ui.screenshot has no host capture', async () => {
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'shot',
              name: 'Shot',
              action: 'ui.screenshot',
              params: { name: 'home' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.steps[0]!.result.status).toBe('unsupported');
    expect(result.steps[0]!.result.action).toBe('screenshot');
  });

  it('swipes the nearest scrollable container', async () => {
    document.body.innerHTML = `
      <div data-testid="scroller" style="overflow: auto; height: 40px">
        <button data-testid="item">Item</button>
      </div>
    `;
    const scroller = document.querySelector(
      '[data-testid="scroller"]',
    ) as HTMLElement;
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'swipe',
              name: 'Swipe',
              action: 'ui.swipe',
              params: { identifier: 'item', direction: 'down' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(scroller.scrollTop).toBe(240);
  });

  it('swipes the window when no scrollable container exists', async () => {
    document.body.innerHTML = `<button data-testid="item">Item</button>`;
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const runner = createRunner({ enabled: true, dom: true });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'swipe',
              name: 'Swipe',
              action: 'ui.swipe',
              params: { identifier: 'item', direction: 'down' },
            },
          ],
        },
      ],
    });
    const result = await runner.runFlow('main', { catalog });
    expect(result.status).toBe('pass');
    expect(scrollBy).toHaveBeenCalled();
  });

  it('treats hidden and display-none elements as not visible', () => {
    document.body.innerHTML = `
      <button data-testid="hidden" hidden>Hidden</button>
      <button data-testid="gone" style="display: none">Gone</button>
      <button data-testid="shown">Shown</button>
    `;
    const hidden = findElements(
      { identifier: 'hidden', visible: true },
      { root: document, testIdAttribute: 'data-testid' },
    );
    const gone = findElements(
      { identifier: 'gone', visible: true },
      { root: document, testIdAttribute: 'data-testid' },
    );
    const shown = findElements(
      { identifier: 'shown', visible: true },
      { root: document, testIdAttribute: 'data-testid' },
    );
    expect(hidden.matches).toEqual([]);
    expect(gone.matches).toEqual([]);
    expect(shown.picked?.textContent).toBe('Shown');
  });

  it('times out waits with fake timers', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<p>Other</p>`;
    const driver = createDomDriver({ pollInterval: 20, defaultTimeout: 0.05 });
    const runner = createRunner({ enabled: true, dom: driver });
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'wait',
              name: 'Wait',
              action: 'ui.waitFor',
              params: { text: 'Ready', timeoutSeconds: 0.05 },
            },
          ],
        },
      ],
    });
    const pending = runner.runFlow('main', { catalog });
    await vi.advanceTimersByTimeAsync(80);
    const result = await pending;
    expect(result.status).toBe('fail');
    expect(result.error).toMatch(/Timed out/i);
  });
});
