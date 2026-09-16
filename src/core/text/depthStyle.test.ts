import { describe, expect, it } from 'vitest';
import { createMask } from '../mask/create';
import { distanceTransform } from './distance';
import { applyDepthStyle } from './depthStyle';

/** 7×7 mask with a filled 5×5 block (1 px border of background). */
function block(): ReturnType<typeof createMask> {
  const m = createMask(7, 7);
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) m.data[y * 7 + x] = 255;
  return m;
}

describe('distanceTransform', () => {
  it('measures the distance from inside pixels to the nearest outside pixel', () => {
    const d = distanceTransform(block());
    expect(d[3 * 7 + 3]).toBeCloseTo(3, 5);
    expect(d[1 * 7 + 3]).toBeCloseTo(1, 5);
    expect(d[3 * 7 + 1]).toBeCloseTo(1, 5);
    expect(d[2 * 7 + 2]).toBeCloseTo(2, 5);
    expect(d[0]).toBe(0);
    expect(d[6 * 7 + 6]).toBe(0);
  });

  it('treats the image border as outside', () => {
    const d = distanceTransform(createMask(3, 3, 255));
    expect(d[4]).toBeCloseTo(2, 5); // centre: nearest outside is just past the border
    expect(d[0]).toBeCloseTo(1, 5);
  });
});

describe('applyDepthStyle', () => {
  it('flat sets every inside pixel to the level and leaves outside at 0', () => {
    const r = applyDepthStyle(block(), { kind: 'flat', level: 180 });
    expect(r.data[3 * 7 + 3]).toBe(180);
    expect(r.data[0]).toBe(0);
  });

  it('linear bevel ramps from the edge to the plateau', () => {
    const r = applyDepthStyle(block(), { kind: 'bevel', radius: 3, profile: 'linear', plateau: 255 });
    expect(r.data[3 * 7 + 3]).toBe(255);
    expect(r.data[1 * 7 + 3]).toBe(85);
    expect(r.data[2 * 7 + 3]).toBe(170);
    expect(r.data[0]).toBe(0);
  });

  it('round bevel is above linear away from the edge', () => {
    const lin = applyDepthStyle(block(), { kind: 'bevel', radius: 3, profile: 'linear', plateau: 255 });
    const round = applyDepthStyle(block(), { kind: 'bevel', radius: 3, profile: 'round', plateau: 255 });
    expect(round.data[1 * 7 + 3]).toBeGreaterThan(lin.data[1 * 7 + 3]);
    expect(round.data[3 * 7 + 3]).toBe(255);
  });

  it('vertical gradient runs from `from` at the top of the shape to `to` at the bottom', () => {
    const r = applyDepthStyle(block(), { kind: 'gradient', direction: 'vertical', from: 255, to: 55 });
    expect(r.data[1 * 7 + 3]).toBe(255);
    expect(r.data[5 * 7 + 3]).toBe(55);
    expect(r.data[3 * 7 + 3]).toBe(155);
    expect(r.data[0]).toBe(0);
  });

  it('scales by anti-aliased coverage', () => {
    const m = block();
    m.data[3 * 7 + 3] = 128;
    const r = applyDepthStyle(m, { kind: 'flat', level: 200 });
    expect(r.data[3 * 7 + 3]).toBe(100);
  });
});
