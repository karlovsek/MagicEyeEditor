import { describe, expect, it } from 'vitest';
import { createMask } from './create';
import { drawGradient, fillEllipse, fillPolygon, fillRect, floodFill, unionRect } from './draw';

const at = (m: ReturnType<typeof createMask>, x: number, y: number) => m.data[y * m.width + x];

describe('fillRect', () => {
  it('fills the half-open rectangle and returns the clipped dirty rect', () => {
    const m = createMask(6, 4);
    const r = fillRect(m, 1, 1, 4, 3, 200);
    expect(r).toEqual({ x: 1, y: 1, w: 3, h: 2 });
    expect(at(m, 1, 1)).toBe(200);
    expect(at(m, 3, 2)).toBe(200);
    expect(at(m, 4, 2)).toBe(0);
    expect(at(m, 0, 0)).toBe(0);
  });

  it('normalises reversed corners and clips to the image', () => {
    const m = createMask(4, 4);
    const r = fillRect(m, 10, 3, -2, 1, 9);
    expect(r).toEqual({ x: 0, y: 1, w: 4, h: 2 });
    expect(at(m, 3, 2)).toBe(9);
    expect(at(m, 3, 3)).toBe(0);
  });
});

describe('fillEllipse', () => {
  it('fills a circle: centre and axis points inside, corners outside', () => {
    const m = createMask(11, 11);
    fillEllipse(m, 5, 5, 4, 4, 255);
    expect(at(m, 5, 5)).toBe(255);
    expect(at(m, 9, 5)).toBe(255);
    expect(at(m, 5, 1)).toBe(255);
    expect(at(m, 1, 1)).toBe(0);
    expect(at(m, 9, 9)).toBe(0);
  });
});

describe('fillPolygon', () => {
  it('fills a triangle with even-odd rule', () => {
    const m = createMask(10, 10);
    const r = fillPolygon(
      m,
      [
        { x: 1, y: 1 },
        { x: 9, y: 1 },
        { x: 1, y: 9 },
      ],
      128,
    );
    expect(at(m, 2, 2)).toBe(128);
    expect(at(m, 8, 8)).toBe(0);
    expect(r).not.toBeNull();
  });

  it('returns null for fewer than three points', () => {
    const m = createMask(4, 4);
    expect(fillPolygon(m, [{ x: 0, y: 0 }], 1)).toBeNull();
  });
});

describe('floodFill', () => {
  it('fills the connected region within tolerance and stops at edges', () => {
    const m = createMask(6, 1);
    m.data.set([10, 12, 15, 60, 10, 10]);
    const r = floodFill(m, 0, 0, 255, 5);
    expect(Array.from(m.data)).toEqual([255, 255, 255, 60, 10, 10]);
    expect(r).toEqual({ x: 0, y: 0, w: 3, h: 1 });
  });

  it('is 4-connected and returns null when out of bounds', () => {
    const m = createMask(3, 3);
    m.data.set([0, 9, 9, 9, 0, 9, 9, 9, 0]);
    floodFill(m, 0, 0, 5, 0);
    expect(at(m, 0, 0)).toBe(5);
    expect(at(m, 1, 1)).toBe(0); // diagonal neighbour not reached
    expect(floodFill(m, 10, 10, 1, 0)).toBeNull();
  });
});

describe('drawGradient', () => {
  it('linear gradient interpolates along the axis and clamps beyond the end points', () => {
    const m = createMask(5, 1);
    drawGradient(m, { type: 'linear', x0: 1, y0: 0, x1: 3, y1: 0, from: 0, to: 200 });
    expect(Array.from(m.data)).toEqual([0, 0, 100, 200, 200]);
  });

  it('radial gradient is `from` at the centre and `to` at the radius', () => {
    const m = createMask(7, 1);
    drawGradient(m, { type: 'radial', x0: 3, y0: 0, x1: 6, y1: 0, from: 255, to: 0 });
    expect(at(m, 3, 0)).toBe(255);
    expect(at(m, 6, 0)).toBe(0);
    expect(at(m, 0, 0)).toBe(0);
    expect(at(m, 4, 0)).toBe(170);
  });

  it('restricts to a region when given', () => {
    const m = createMask(4, 2);
    const r = drawGradient(m, { type: 'linear', x0: 0, y0: 0, x1: 3, y1: 0, from: 255, to: 255, region: { x: 0, y: 1, w: 4, h: 1 } });
    expect(at(m, 0, 0)).toBe(0);
    expect(at(m, 0, 1)).toBe(255);
    expect(r).toEqual({ x: 0, y: 1, w: 4, h: 1 });
  });
});

describe('unionRect', () => {
  it('unions rects and tolerates nulls', () => {
    expect(unionRect(null, { x: 1, y: 1, w: 2, h: 2 })).toEqual({ x: 1, y: 1, w: 2, h: 2 });
    expect(unionRect({ x: 0, y: 0, w: 1, h: 1 }, { x: 3, y: 4, w: 1, h: 1 })).toEqual({ x: 0, y: 0, w: 4, h: 5 });
    expect(unionRect(null, null)).toBeNull();
  });
});
