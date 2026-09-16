import { describe, expect, it } from 'vitest';
import { PROCEDURAL_KINDS, proceduralMask } from './procedural';

describe('proceduralMask', () => {
  it('sphere is brightest at the centre and background at the corners', () => {
    const m = proceduralMask('sphere', 64, 64);
    expect(m.data[32 * 64 + 32]).toBe(255);
    expect(m.data[0]).toBe(0);
    expect(m.data[63]).toBe(0);
  });

  it('steps are piecewise constant and increase towards the centre', () => {
    const m = proceduralMask('steps', 100, 100);
    const edge = m.data[50 * 100 + 2];
    const mid = m.data[50 * 100 + 25];
    const centre = m.data[50 * 100 + 50];
    expect(edge).toBeLessThan(mid);
    expect(mid).toBeLessThan(centre);
  });

  it('every kind produces a mask of the requested size within 0..255', () => {
    for (const kind of PROCEDURAL_KINDS) {
      const m = proceduralMask(kind, 20, 10);
      expect(m.width).toBe(20);
      expect(m.height).toBe(10);
      expect(m.data.length).toBe(200);
      let max = 0;
      for (const v of m.data) max = Math.max(max, v);
      expect(max).toBeGreaterThan(0);
    }
  });
});
