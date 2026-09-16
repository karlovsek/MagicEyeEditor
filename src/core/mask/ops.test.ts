import { describe, expect, it } from 'vitest';
import { createMask } from './create';
import { autoLevels, blurMask, feather, flipMask, histogram, invertMask, levels, threshold } from './ops';

describe('levels', () => {
  it('is identity with default points and gamma 1', () => {
    const m = createMask(3, 1);
    m.data.set([0, 128, 255]);
    const r = levels(m, { inBlack: 0, inWhite: 255, outBlack: 0, outWhite: 255, gamma: 1 });
    expect(Array.from(r.data)).toEqual([0, 128, 255]);
  });

  it('remaps input range to output range and clamps', () => {
    const m = createMask(4, 1);
    m.data.set([0, 64, 128, 255]);
    const r = levels(m, { inBlack: 64, inWhite: 128, outBlack: 0, outWhite: 255, gamma: 1 });
    expect(Array.from(r.data)).toEqual([0, 0, 255, 255]);
  });

  it('gamma brightens midtones when > 1', () => {
    const m = createMask(1, 1, 128);
    const r = levels(m, { inBlack: 0, inWhite: 255, outBlack: 0, outWhite: 255, gamma: 2 });
    expect(r.data[0]).toBeGreaterThan(128);
  });
});

describe('invert / threshold / flip', () => {
  it('inverts values', () => {
    const m = createMask(2, 1);
    m.data.set([0, 200]);
    expect(Array.from(invertMask(m).data)).toEqual([255, 55]);
  });

  it('thresholds to 0/255', () => {
    const m = createMask(3, 1);
    m.data.set([10, 128, 200]);
    expect(Array.from(threshold(m, 128).data)).toEqual([0, 255, 255]);
  });

  it('flips horizontally and vertically', () => {
    const m = createMask(2, 2);
    m.data.set([1, 2, 3, 4]);
    expect(Array.from(flipMask(m, 'x').data)).toEqual([2, 1, 4, 3]);
    expect(Array.from(flipMask(m, 'y').data)).toEqual([3, 4, 1, 2]);
  });
});

describe('blurMask', () => {
  it('keeps a constant image constant', () => {
    const r = blurMask(createMask(9, 9, 77), 2);
    for (const v of r.data) expect(v).toBe(77);
  });

  it('spreads a spike symmetrically and lowers its peak', () => {
    const m = createMask(15, 15);
    m.data[7 * 15 + 7] = 255;
    const r = blurMask(m, 1.5);
    expect(r.data[7 * 15 + 7]).toBeLessThan(255);
    expect(r.data[7 * 15 + 6]).toBe(r.data[7 * 15 + 8]);
    expect(r.data[6 * 15 + 7]).toBe(r.data[8 * 15 + 7]);
    expect(r.data[7 * 15 + 6]).toBeGreaterThan(0);
  });

  it('radius 0 returns a copy', () => {
    const m = createMask(3, 1);
    m.data.set([1, 2, 3]);
    const r = blurMask(m, 0);
    expect(Array.from(r.data)).toEqual([1, 2, 3]);
    expect(r.data).not.toBe(m.data);
  });
});

describe('feather', () => {
  it('softens the edge but leaves the interior untouched', () => {
    const m = createMask(21, 21);
    for (let y = 4; y < 17; y++) for (let x = 4; x < 17; x++) m.data[y * 21 + x] = 200;
    const r = feather(m, 2);
    expect(r.data[10 * 21 + 10]).toBe(200);
    expect(r.data[4 * 21 + 10]).toBeLessThan(200);
    expect(r.data[4 * 21 + 10]).toBeGreaterThan(0);
    expect(r.data[0]).toBe(0);
  });
});

describe('histogram / autoLevels', () => {
  it('histogram counts every pixel', () => {
    const m = createMask(4, 1);
    m.data.set([0, 0, 7, 255]);
    const h = histogram(m);
    expect(h[0]).toBe(2);
    expect(h[7]).toBe(1);
    expect(h[255]).toBe(1);
    expect(h.reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('autoLevels stretches the used range to 0..255', () => {
    const m = createMask(4, 1);
    m.data.set([50, 100, 150, 200]);
    const r = autoLevels(m, 0);
    expect(r.data[0]).toBe(0);
    expect(r.data[3]).toBe(255);
    expect(r.data[1]).toBe(85);
  });
});
