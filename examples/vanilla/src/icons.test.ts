import { describe, expect, it } from 'vitest';
import { iconPaths } from './icons.js';

type Point = { x: number; y: number };

function pathBounds(d: string): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (x: number, y: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  const num = () => Number(tokens[i++]);
  let cmd = '';
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) cmd = tokens[i++]!;
    const rel = cmd === cmd.toLowerCase();
    const kind = cmd.toUpperCase();
    if (kind === 'M') {
      let x = num();
      let y = num();
      if (rel) {
        x += cx;
        y += cy;
      }
      cx = x;
      cy = y;
      sx = x;
      sy = y;
      add(x, y);
      cmd = rel ? 'l' : 'L';
    } else if (kind === 'L') {
      let x = num();
      let y = num();
      if (rel) {
        x += cx;
        y += cy;
      }
      cx = x;
      cy = y;
      add(x, y);
    } else if (kind === 'H') {
      let x = num();
      if (rel) x += cx;
      cx = x;
      add(cx, cy);
    } else if (kind === 'V') {
      let y = num();
      if (rel) y += cy;
      cy = y;
      add(cx, cy);
    } else if (kind === 'C') {
      const pts: Point[] = [];
      for (let n = 0; n < 3; n++) {
        let x = num();
        let y = num();
        if (rel) {
          x += cx;
          y += cy;
        }
        pts.push({ x, y });
        add(x, y);
      }
      cx = pts[2]!.x;
      cy = pts[2]!.y;
    } else if (kind === 'S' || kind === 'Q') {
      for (let n = 0; n < 2; n++) {
        let x = num();
        let y = num();
        if (rel) {
          x += cx;
          y += cy;
        }
        add(x, y);
        if (n === 1) {
          cx = x;
          cy = y;
        }
      }
    } else if (kind === 'T') {
      let x = num();
      let y = num();
      if (rel) {
        x += cx;
        y += cy;
      }
      cx = x;
      cy = y;
      add(x, y);
    } else if (kind === 'A') {
      num();
      num();
      num();
      num();
      num();
      let x = num();
      let y = num();
      if (rel) {
        x += cx;
        y += cy;
      }
      cx = x;
      cy = y;
      add(x, y);
    } else if (kind === 'Z') {
      cx = sx;
      cy = sy;
    } else {
      throw new Error(`Unsupported path command ${cmd}`);
    }
  }
  return { minX, minY, maxX, maxY };
}

describe('icon paths', () => {
  it('draws every icon in the 960 Material Symbols viewBox', () => {
    const names = Object.keys(iconPaths);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const d = iconPaths[name]!;
      expect(d.startsWith('M') || d.startsWith('m'), name).toBe(true);
      const box = pathBounds(d);
      expect(box.maxX - box.minX, `${name} width`).toBeGreaterThan(100);
      expect(box.maxY - box.minY, `${name} height`).toBeGreaterThan(100);
      expect(box.minX, `${name} minX`).toBeGreaterThanOrEqual(-2);
      expect(box.maxX, `${name} maxX`).toBeLessThanOrEqual(962);
      expect(box.minY, `${name} minY`).toBeGreaterThanOrEqual(-962);
      expect(box.maxY, `${name} maxY`).toBeLessThanOrEqual(2);
    }
  });
});
