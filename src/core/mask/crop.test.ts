import { describe, expect, it } from 'vitest';
import { cropRgba } from './crop';

describe('cropRgba', () => {
  it('copies the requested pixels and clips to the image', () => {
    const img = { width: 3, height: 2, data: new Uint8ClampedArray(24).map((_, i) => i) };
    const c = cropRgba(img, { x: 1, y: 0, w: 5, h: 1 });
    expect(c.width).toBe(2);
    expect(c.height).toBe(1);
    expect(Array.from(c.data)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('returns a copy for a null rect', () => {
    const img = { width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 4]) };
    const c = cropRgba(img, null);
    expect(Array.from(c.data)).toEqual([1, 2, 3, 4]);
    expect(c.data).not.toBe(img.data);
  });
});
