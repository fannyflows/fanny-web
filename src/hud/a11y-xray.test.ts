import { afterEach, describe, expect, it } from 'vitest';
import { scanA11y } from './a11y-xray.js';

afterEach(() => {
  document.body.replaceChildren();
});

describe('scanA11y', () => {
  it('flags a small unlabeled button', () => {
    document.body.innerHTML =
      '<button style="width:20px;height:20px" aria-label=""></button>';
    const button = document.querySelector('button')!;
    // jsdom may report 0×0; force a layout box when available.
    Object.defineProperty(button, 'getBoundingClientRect', {
      value: () => ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        bottom: 20,
        right: 20,
        width: 20,
        height: 20,
        toJSON() {
          return this;
        },
      }),
    });
    const report = scanA11y(document, { minTargetSize: 48 });
    expect(report.counts.touchTarget).toBeGreaterThan(0);
    expect(report.counts.missingLabel).toBeGreaterThan(0);
    expect(report.minTargetSize).toBe(48);
  });

  it('skips Fanny tool chrome', () => {
    document.body.innerHTML =
      '<div data-fanny-tool-chrome="x"><button style="width:10px;height:10px"></button></div>';
    const report = scanA11y(document, { minTargetSize: 48 });
    expect(report.findings).toEqual([]);
  });

  it('skips chrome inside a shadow tree', () => {
    const host = document.createElement('div');
    host.setAttribute('data-fanny-hud', '');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<button style="width:10px;height:10px">Inspect finders</button>';
    document.body.append(host);
    const button = shadow.querySelector('button')!;
    Object.defineProperty(button, 'getBoundingClientRect', {
      value: () => ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        bottom: 10,
        right: 10,
        width: 10,
        height: 10,
        toJSON() {
          return this;
        },
      }),
    });
    const report = scanA11y(document, { minTargetSize: 48 });
    expect(report.findings).toEqual([]);
  });
});
