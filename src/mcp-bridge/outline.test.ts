import { describe, expect, it } from 'vitest';
import { collectOutlineLines } from './outline.js';

describe('collectOutlineLines', () => {
  it('emits finder-ready rows for test ids and buttons', () => {
    document.body.innerHTML = `
      <main>
        <h1 data-testid="title">Field desk</h1>
        <input data-testid="emailField" aria-label="Email" />
        <button data-testid="signInButton">Sign in</button>
      </main>
    `;
    const lines = collectOutlineLines(document, 'data-testid');
    expect(lines.some((line) => line.includes('key=emailField'))).toBe(true);
    expect(lines.some((line) => line.includes('key=signInButton'))).toBe(true);
    expect(lines.some((line) => line.includes('type=button'))).toBe(true);
  });
});
