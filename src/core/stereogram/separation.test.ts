import { describe, expect, it } from 'vitest';
import { eyeSeparationPx, separation, viewingInfo } from './separation';
import { DEFAULT_PARAMS } from './types';

describe('separation', () => {
  it('computes E = 180 px for 72 dpi and 2.5 inch eye separation', () => {
    expect(eyeSeparationPx(72, 2.5)).toBe(180);
  });

  it('matches the paper values s(0) = 90 and s(1) = 72', () => {
    const E = 180;
    const mu = 1 / 3;
    expect(separation(0, E, mu)).toBe(90);
    expect(separation(1, E, mu)).toBe(72);
  });

  it('is monotonically non-increasing in z', () => {
    let prev = Infinity;
    for (let z = 0; z <= 1.0001; z += 0.01) {
      const s = separation(z, 180, 1 / 3);
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });
});

describe('viewingInfo', () => {
  it('describes the defaults as a 120 px repeat with 12.5 % disparity', () => {
    const v = viewingInfo(DEFAULT_PARAMS);
    expect(v.repeatPx).toBe(120);
    expect(v.nearPx).toBe(105);
    expect(v.disparityPx).toBe(15);
    expect(v.disparityRatio).toBeCloseTo(0.125, 5);
    expect(v.repeatCm).toBeCloseTo(3.175, 3);
  });

  it('keeps the physical repeat when dpi changes', () => {
    const screen = viewingInfo(DEFAULT_PARAMS);
    const print = viewingInfo({ ...DEFAULT_PARAMS, dpi: 300 });
    expect(print.repeatPx).toBe(375);
    expect(print.repeatCm).toBeCloseTo(screen.repeatCm, 2);
  });
});
