import { describe, expect, it } from 'vitest';
import { createMask } from '../mask/create';
import { depthBackground, type BackgroundOptions } from './background';
import { depthToMask, depthToMask16 } from './postprocess';

const depth = { width: 4, height: 1, data: Float32Array.from([0, 1, 2, 4]) };
const base: BackgroundOptions = { bgMode: 'none', lasso: [], crop: null, samMask: null, bgThreshold: 0.5, invert: false };
const kept = (o: Partial<BackgroundOptions>) => {
  const bg = depthBackground(depth, { ...base, ...o });
  return bg && Array.from(bg.data);
};

describe('depthBackground', () => {
  it('keeps everything without a usable selection', () => {
    expect(kept({})).toBeNull();
    expect(kept({ bgMode: 'segment' })).toBeNull();
    expect(kept({ bgMode: 'lasso', lasso: [{ x: 0, y: 0 }] })).toBeNull();
  });

  it('cuts off the far side, following inversion', () => {
    expect(kept({ bgMode: 'threshold' })).toEqual([0, 0, 255, 255]);
    expect(kept({ bgMode: 'threshold', invert: true })).toEqual([255, 255, 255, 0]);
  });

  it('shifts the lasso into the cropped region', () => {
    const lasso = [{ x: 11, y: 4 }, { x: 13, y: 4 }, { x: 13, y: 7 }, { x: 11, y: 7 }];
    expect(kept({ bgMode: 'lasso', lasso, crop: { x: 10, y: 5 } })).toEqual([0, 255, 255, 0]);
  });

  it('removes the same pixels from the 8- and 16-bit output', () => {
    const samMask = createMask(4, 1);
    samMask.data.set([0, 255, 0, 255]);
    const o = { near: 1, far: 0, background: depthBackground(depth, { ...base, bgMode: 'segment', samMask }) };
    expect(Array.from(depthToMask(depth, o).data)).toEqual([0, 64, 0, 255]);
    expect(Array.from(depthToMask16(depth, o).data)).toEqual([0, 16384, 0, 65535]);
  });
});
