import { afterEach, describe, expect, it } from 'vitest';
import { candidatesFor, inspectAt, stepJson } from './finder-inspector.js';

afterEach(() => {
  document.body.replaceChildren();
});

describe('finder inspector', () => {
  it('ranks a unique data-testid ahead of text', () => {
    document.body.innerHTML =
      '<button data-testid="go-btn">Go</button><button>Other</button>';
    const button = document.querySelector('button')!;
    const candidates = candidatesFor(button, document);
    expect(candidates[0]?.kind).toBe('key');
    expect(candidates.some((item) => item.kind === 'identifier')).toBe(true);
    expect(candidates.find((item) => item.kind === 'key')?.isUnique).toBe(true);
    expect(candidates.some((item) => item.kind === 'text')).toBe(true);
  });

  it('inspectAt hits the control under the pointer', () => {
    document.body.innerHTML = '<button data-testid="hit">Hit</button>';
    const button = document.querySelector('button')!;
    Object.defineProperty(button, 'getBoundingClientRect', {
      value: () => ({
        x: 10,
        y: 10,
        top: 10,
        left: 10,
        bottom: 50,
        right: 90,
        width: 80,
        height: 40,
        toJSON() {
          return this;
        },
      }),
    });
    const inspection = inspectAt(20, 20, document);
    expect(inspection?.target).toBe(button);
    expect(inspection?.candidates.length).toBeGreaterThan(0);
  });

  it('stepJson writes tap / waitFor / readText payloads', () => {
    const json = stepJson({
      action: 'ui.tap',
      params: { identifier: 'go' },
    });
    expect(json).toContain('"action": "ui.tap"');
    expect(json).toContain('"identifier": "go"');
    expect(json).toContain('"id": "tap_inspect"');
  });
});
