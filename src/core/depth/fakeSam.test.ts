import { describe, expect, it } from 'vitest';
import { FakeSegmenter } from './fakeSam';

/** 8×4 image: left half red, right half blue, with a green 2×2 patch at the top-left. */
function image() {
  const w = 8;
  const h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const green = x < 2 && y < 2;
      data[o] = green ? 0 : x < 4 ? 220 : 10;
      data[o + 1] = green ? 200 : 20;
      data[o + 2] = green ? 0 : x < 4 ? 10 : 230;
      data[o + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

describe('FakeSegmenter', () => {
  it('selects the connected colour region around a positive point', async () => {
    const seg = new FakeSegmenter();
    await seg.load();
    await seg.setImage(image());
    const { mask, score } = await seg.segment([{ x: 3, y: 3, label: 1 }]);
    expect(score).toBe(1);
    expect(mask.data[3 * 8 + 3]).toBe(255);
    expect(mask.data[3 * 8 + 0]).toBe(255);
    expect(mask.data[0]).toBe(0); // green patch excluded
    expect(mask.data[3 * 8 + 6]).toBe(0); // blue half excluded
  });

  it('negative points carve out their region', async () => {
    const seg = new FakeSegmenter();
    await seg.setImage(image());
    const { mask } = await seg.segment([
      { x: 3, y: 3, label: 1 },
      { x: 6, y: 1, label: 1 },
      { x: 6, y: 3, label: 0 },
    ]);
    expect(mask.data[3 * 8 + 3]).toBe(255);
    expect(mask.data[1 * 8 + 6]).toBe(0);
  });

  it('throws without an image', async () => {
    await expect(new FakeSegmenter().segment([])).rejects.toThrow(/setImage/);
  });
});
