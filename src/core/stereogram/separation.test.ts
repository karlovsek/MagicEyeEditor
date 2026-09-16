import { describe, expect, it } from 'vitest';
import { eyeSeparationPx, separation } from './separation';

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
