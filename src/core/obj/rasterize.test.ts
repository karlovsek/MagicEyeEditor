import { describe, expect, it } from 'vitest';
import { parseObj } from './parse';
import { rasterizeDepth } from './rasterize';
import { depthBufferToMask } from './bake';

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** Axis-aligned square in the xy plane at depth z spanning [-s, s]. */
function square(s: number, z: number, offset = 0): string {
  return [`v ${-s} ${-s} ${z}`, `v ${s} ${-s} ${z}`, `v ${s} ${s} ${z}`, `v ${-s} ${s} ${z}`, `f ${1 + offset} ${2 + offset} ${3 + offset} ${4 + offset}`].join('\n');
}

describe('rasterizeDepth', () => {
  it('covers the centre of the viewport and leaves the corners empty', () => {
    const z = rasterizeDepth(parseObj(square(0.5, 0)), IDENTITY, 10, 10);
    expect(z[5 * 10 + 5]).toBeCloseTo(0, 5);
    expect(z[0]).toBe(Infinity);
    expect(z[9 * 10 + 9]).toBe(Infinity);
    // The square spans NDC [-0.5, 0.5] → pixels 2.5..7.5; pixel centre 3.5 is inside, 1.5 is outside.
    expect(z[5 * 10 + 3]).toBeCloseTo(0, 5);
    expect(z[5 * 10 + 1]).toBe(Infinity);
  });

  it('keeps the nearest surface when triangles overlap', () => {
    // Small square spans pixels 3.75..6.25, so centre 5.5 sees it and centre 3.5 sees only the big one.
    const mesh = parseObj(`${square(0.5, 0.2)}\n${square(0.25, -0.5, 4)}`);
    const z = rasterizeDepth(mesh, IDENTITY, 10, 10);
    expect(z[5 * 10 + 5]).toBeCloseTo(-0.5, 5);
    expect(z[5 * 10 + 3]).toBeCloseTo(0.2, 5);
  });

  it('interpolates depth across a tilted triangle', () => {
    // Left edge at z = -1, right edge at z = 1.
    const mesh = parseObj(`v -1 -1 -1\nv 1 -1 1\nv 1 1 1\nv -1 1 -1\nf 1 2 3 4`);
    const z = rasterizeDepth(mesh, IDENTITY, 20, 4);
    expect(z[2 * 20 + 0]).toBeLessThan(z[2 * 20 + 10]);
    expect(z[2 * 20 + 10]).toBeLessThan(z[2 * 20 + 19]);
    expect(z[2 * 20 + 10]).toBeCloseTo(0.05, 3);
  });

  it('skips fragments outside the clip volume', () => {
    const z = rasterizeDepth(parseObj(square(0.5, 3)), IDENTITY, 4, 4);
    for (const v of z) expect(v).toBe(Infinity);
  });
});

describe('depthBufferToMask', () => {
  it('maps nearest to 255, farthest to 1 and empty to 0 with automatic range', () => {
    const z = Float32Array.from([-0.5, 0, 0.5, Infinity]);
    const r = depthBufferToMask(z, 4, 1, {});
    expect(Array.from(r.mask.data)).toEqual([255, 128, 1, 0]);
    expect(r.autoNear).toBe(-0.5);
    expect(r.autoFar).toBe(0.5);
  });

  it('honours explicit near/far and clamps', () => {
    const z = Float32Array.from([-0.5, 0, 0.5, Infinity]);
    const r = depthBufferToMask(z, 4, 1, { near: 0, far: 0.5 });
    expect(Array.from(r.mask.data)).toEqual([255, 255, 1, 0]);
  });

  it('inverts when asked', () => {
    const z = Float32Array.from([-0.5, 0.5, Infinity]);
    const r = depthBufferToMask(z, 3, 1, { invert: true });
    expect(Array.from(r.mask.data)).toEqual([1, 255, 0]);
  });

  it('linearises perspective depth so eye distance drives the ramp', () => {
    const n = 1;
    const f = 10;
    const ndc = (eye: number) => (f + n) / (f - n) - (2 * f * n) / ((f - n) * eye);
    const z = Float32Array.from([ndc(2), ndc(6), ndc(10)]);
    const r = depthBufferToMask(z, 3, 1, { perspective: { near: n, far: f } });
    expect(r.mask.data[0]).toBe(255);
    expect(r.mask.data[2]).toBe(1);
    // Eye depth 6 is halfway between 2 and 10 → midpoint of the ramp.
    expect(r.mask.data[1]).toBe(128);
    expect(r.autoNear).toBeCloseTo(2, 4);
    expect(r.autoFar).toBeCloseTo(10, 4);
  });

  it('returns an all-zero mask for an empty buffer', () => {
    const r = depthBufferToMask(Float32Array.from([Infinity, Infinity]), 2, 1, {});
    expect(Array.from(r.mask.data)).toEqual([0, 0]);
  });
});
