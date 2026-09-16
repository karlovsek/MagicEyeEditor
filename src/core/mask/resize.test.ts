import { describe, expect, it } from 'vitest';
import { createMask } from './create';
import { fitMask, resizeMask, resizeRgba } from './resize';
import { maskFromRgba, maskToRgba } from './convert';

describe('resizeMask', () => {
  it('nearest doubles pixels exactly', () => {
    const m = createMask(2, 1);
    m.data[0] = 10;
    m.data[1] = 200;
    const r = resizeMask(m, 4, 1, 'nearest');
    expect(Array.from(r.data)).toEqual([10, 10, 200, 200]);
  });

  it('bilinear keeps a constant image constant', () => {
    const m = createMask(5, 3, 77);
    const r = resizeMask(m, 9, 7, 'bilinear');
    expect(r.width).toBe(9);
    expect(r.height).toBe(7);
    for (const v of r.data) expect(v).toBe(77);
  });
});

describe('fitMask', () => {
  it('contain centres the image with background padding', () => {
    const m = createMask(2, 2, 255);
    const f = fitMask(m, 6, 2, 'contain', 0);
    expect(Array.from(f.data.subarray(0, 6))).toEqual([0, 0, 255, 255, 0, 0]);
  });

  it('stretch fills the target', () => {
    const m = createMask(2, 2, 255);
    const f = fitMask(m, 6, 2, 'stretch');
    for (const v of f.data) expect(v).toBe(255);
  });

  it('cover fills the target and crops', () => {
    const m = createMask(4, 2, 255);
    const f = fitMask(m, 2, 2, 'cover');
    expect(f.width).toBe(2);
    for (const v of f.data) expect(v).toBe(255);
  });

  it('returns the same-sized mask untouched', () => {
    const m = createMask(3, 3, 9);
    expect(fitMask(m, 3, 3, 'contain').data).toEqual(m.data);
  });
});

describe('rgba conversion', () => {
  it('maskFromRgba uses luminance and maskToRgba is grayscale opaque', () => {
    const rgba = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) };
    const m = maskFromRgba(rgba);
    expect(m.data[0]).toBe(76); // 0.299 * 255
    const back = maskToRgba(m);
    expect(Array.from(back.data)).toEqual([76, 76, 76, 255]);
  });

  it('resizeRgba keeps constant colour', () => {
    const rgba = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(9) };
    const r = resizeRgba(rgba, 5, 3);
    for (const v of r.data) expect(v).toBe(9);
  });
});
