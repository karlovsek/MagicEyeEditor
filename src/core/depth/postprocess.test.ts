import { describe, expect, it } from 'vitest';
import { createMask } from '../mask/create';
import { depthHistogram, depthToMask, depthToMask16, normalizeDepth, resizeDepth } from './postprocess';
import { FakeDepthEstimator } from './fake';
import { availableDtypes, MODELS, modelByRepo } from './modelRegistry';

const dm = (w: number, h: number, values: number[]) => ({ width: w, height: h, data: Float32Array.from(values) });

describe('normalizeDepth', () => {
  it('maps min..max to 0..1 and flat input to zeros', () => {
    expect(Array.from(normalizeDepth(dm(3, 1, [2, 4, 6])).data)).toEqual([0, 0.5, 1]);
    expect(Array.from(normalizeDepth(dm(2, 1, [5, 5])).data)).toEqual([0, 0]);
  });
});

describe('resizeDepth', () => {
  it('keeps a constant field constant and interpolates a ramp', () => {
    const c = resizeDepth(dm(2, 2, [3, 3, 3, 3]), 5, 3);
    for (const v of c.data) expect(v).toBeCloseTo(3, 6);
    const r = resizeDepth(dm(2, 1, [0, 1]), 4, 1);
    expect(r.data[0]).toBeLessThan(r.data[3]);
    expect(r.data[1]).toBeLessThan(r.data[2]);
  });
});

describe('depthToMask', () => {
  it('maps near → 255 and far → 0 with clipping', () => {
    const m = depthToMask(dm(5, 1, [0, 0.25, 0.5, 0.75, 1]), { near: 0.75, far: 0.25 });
    expect(Array.from(m.data)).toEqual([0, 0, 128, 255, 255]);
  });

  it('accepts near/far in either order and supports inversion', () => {
    const a = depthToMask(dm(3, 1, [0, 0.5, 1]), { near: 0, far: 1 });
    expect(Array.from(a.data)).toEqual([0, 128, 255]);
    const b = depthToMask(dm(3, 1, [0, 0.5, 1]), { near: 1, far: 0, invert: true });
    expect(Array.from(b.data)).toEqual([255, 128, 0]);
  });

  it('produces a 16-bit ramp consistent with the 8-bit one', () => {
    const d = dm(3, 1, [0, 0.5, 1]);
    const m16 = depthToMask16(d, { near: 1, far: 0 });
    expect(Array.from(m16.data)).toEqual([0, 32768, 65535]);
    expect(m16.data[1] >> 8).toBe(depthToMask(d, { near: 1, far: 0 }).data[1]);
  });

  it('forces background pixels to 0', () => {
    const bg = createMask(3, 1);
    bg.data.set([255, 0, 255]);
    const m = depthToMask(dm(3, 1, [1, 1, 0]), { near: 1, far: 0, background: bg });
    expect(Array.from(m.data)).toEqual([255, 0, 0]);
  });
});

describe('depthHistogram', () => {
  it('bins normalised values', () => {
    const h = depthHistogram(dm(4, 1, [0, 0.5, 0.999, 1]), 4);
    expect(Array.from(h)).toEqual([1, 0, 1, 2]);
  });
});

describe('FakeDepthEstimator', () => {
  it('produces a depth map of the image size that is nearest at a bright centre', async () => {
    const est = new FakeDepthEstimator();
    const progress: string[] = [];
    await est.load((p) => progress.push(p.kind));
    expect(progress).toContain('status');
    const img = { width: 9, height: 9, data: new Uint8ClampedArray(9 * 9 * 4).fill(255) };
    const d = await est.estimate(img);
    expect(d.width).toBe(9);
    expect(d.data[4 * 9 + 4]).toBeGreaterThan(d.data[0]);
  });
});

describe('modelRegistry', () => {
  it('lists the bundled model specs', () => {
    expect(MODELS.length).toBeGreaterThanOrEqual(3);
    expect(modelByRepo('onnx-community/depth-anything-v2-small')?.kind).toBe('depth');
  });

  it('reports available dtypes from a manifest', () => {
    const spec = modelByRepo('onnx-community/depth-anything-v2-small')!;
    expect(availableDtypes(spec, null)).toEqual([]);
    const manifest = {
      fetchedAt: 'x',
      ort: true,
      models: [{ id: spec.id, repo: spec.repo, files: [{ path: 'onnx/model_q4f16.onnx', size: 1 }, { path: 'config.json', size: 1 }] }],
    };
    expect(availableDtypes(spec, manifest)).toEqual(['q4f16']);
  });
});
