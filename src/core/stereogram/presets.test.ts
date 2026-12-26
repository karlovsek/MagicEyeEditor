import { describe, expect, it } from 'vitest';
import { PRESETS } from './presets';
import { viewingInfo } from './separation';
import { DEFAULT_PARAMS } from './types';

describe('PRESETS', () => {
  it('every preset merged over the defaults is a valid, renderable parameter set', () => {
    for (const preset of PRESETS) {
      const p = { ...DEFAULT_PARAMS, ...preset.params };
      expect(p.depthMin, preset.name).toBeLessThan(p.depthMax);
      expect(p.dpi, preset.name).toBeGreaterThanOrEqual(40);
      expect(viewingInfo(p).repeatPx, preset.name).toBeGreaterThan(0);
    }
  });

  it('"Easy to see" keeps the disparity at or under 15 % of the repeat', () => {
    const easy = PRESETS.find((p) => p.name === 'Easy to see');
    expect(easy).toBeDefined();
    expect(viewingInfo({ ...DEFAULT_PARAMS, ...easy!.params }).disparityRatio).toBeLessThanOrEqual(0.15);
  });

  it('has unique names', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length);
  });

  // Width, repeat and nearest separation as measured in the reference images.
  it.each([
    ['Candle', 1688, 422, 335],
    ['Shark', 3840, 320, 224],
  ])('the %s preset matches the geometry of its reference image', (name, width, repeat, near) => {
    const p = { ...DEFAULT_PARAMS, ...PRESETS.find((x) => x.name.startsWith(name))!.params };
    const v = viewingInfo(p);
    expect(p.width).toBe(width);
    expect(v.repeatPx).toBe(repeat);
    expect(Math.abs(v.nearPx - near)).toBeLessThanOrEqual(1);
  });
});
