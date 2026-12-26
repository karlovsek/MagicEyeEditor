import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, type StereogramParams } from './types';
import { prepareDepth, renderStereogram } from './render';
import { eyeSeparationPx, separation } from './separation';
import { createMask } from '../mask/create';
import type { MaskBitmap, RgbaBitmap } from '../mask/types';

function params(p: Partial<StereogramParams> = {}): StereogramParams {
  return { ...DEFAULT_PARAMS, width: 200, height: 4, helperDots: false, mode: 'random-dot', ...p };
}

function pixel(img: RgbaBitmap, x: number, y: number): number[] {
  const o = (y * img.width + x) * 4;
  return Array.from(img.data.subarray(o, o + 4));
}

/** Depth of every output pixel. */
function depths(mask: MaskBitmap, p: StereogramParams): number[] {
  const { levels, z } = prepareDepth(mask, p);
  return Array.from(levels, (level) => z[level]);
}

describe('prepareDepth', () => {
  it('fits with contain, centres, and maps 0..255 to depthMin..depthMax', () => {
    const m = createMask(2, 2, 255);
    const d = depths(m, params({ width: 4, height: 2, depthMin: 0.2, depthMax: 0.8 }));
    expect(d.length).toBe(8);
    // Left/right columns are padding (mask value 0 → depthMin), middle two are the mask (255 → depthMax).
    expect(d[0]).toBeCloseTo(0.2, 5);
    expect(d[3]).toBeCloseTo(0.2, 5);
    expect(d[1]).toBeCloseTo(0.8, 5);
    expect(d[2]).toBeCloseTo(0.8, 5);
  });

  it('inverts depth when requested', () => {
    const m = createMask(2, 2, 0);
    const d = depths(m, params({ width: 2, height: 2, depthMax: 1, invertDepth: true }));
    expect(d[0]).toBeCloseTo(1, 5);
  });

  it('flips z for cross-eyed viewing', () => {
    const m = createMask(2, 2, 255);
    const d = depths(m, params({ width: 2, height: 2, depthMax: 1, viewing: 'cross-eyed' }));
    expect(d[0]).toBeCloseTo(0, 5);
  });
});

describe('DEFAULT_PARAMS', () => {
  it('defaults to a pattern texture', () => {
    expect(DEFAULT_PARAMS.mode).toBe('pattern');
  });
});

describe('renderStereogram', () => {
  it('falls back to random dots when the mode is pattern but no pattern is given', () => {
    const p = params({ mode: 'pattern' });
    const m = createMask(p.width, p.height, 0);
    const out = renderStereogram(m, p, null);
    const dots = renderStereogram(m, { ...p, mode: 'random-dot' });
    expect(out.data).toEqual(dots.data);
  });

  it('produces a deterministic random-dot image for a seed and a different one for another seed', () => {
    const m = createMask(200, 4, 0);
    const a = renderStereogram(m, params({ randomDot: { ...DEFAULT_PARAMS.randomDot, seed: 7 } }));
    const b = renderStereogram(m, params({ randomDot: { ...DEFAULT_PARAMS.randomDot, seed: 7 } }));
    const c = renderStereogram(m, params({ randomDot: { ...DEFAULT_PARAMS.randomDot, seed: 8 } }));
    expect(a.data).toEqual(b.data);
    expect(a.data).not.toEqual(c.data);
    expect(a.width).toBe(200);
    expect(a.height).toBe(4);
  });

  it('repeats far-plane pixels with period s(0) in random-dot mode', () => {
    const p = params();
    const m = createMask(p.width, p.height, 0);
    const out = renderStereogram(m, p);
    const s0 = separation(0, eyeSeparationPx(p.dpi, p.eyeSepInches), p.mu);
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x + s0 < p.width; x++) expect(pixel(out, x, y)).toEqual(pixel(out, x + s0, y));
    }
  });

  it('reproduces the pattern tile with period tileW across the whole row when the mask is flat', () => {
    const p = params({ mode: 'pattern', pattern: { tileScale: 1 } });
    const s0 = separation(0, eyeSeparationPx(p.dpi, p.eyeSepInches), p.mu);
    // Tile already sized tileW x 2 so resampling is identity.
    const tile: RgbaBitmap = { width: s0, height: 2, data: new Uint8ClampedArray(s0 * 2 * 4) };
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < s0; x++) {
        const o = (y * s0 + x) * 4;
        tile.data[o] = x;
        tile.data[o + 1] = y * 100;
        tile.data[o + 2] = 255 - x;
        tile.data[o + 3] = 255;
      }
    }
    const m = createMask(p.width, p.height, 0);
    const out = renderStereogram(m, p, tile);
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        const tx = x % s0;
        const ty = y % 2;
        expect(pixel(out, x, y)).toEqual([tx, ty * 100, 255 - tx, 255]);
      }
    }
  });

  it('draws helper dots when enabled', () => {
    const p = params({ width: 300, height: 60, helperDots: true, randomDot: { ...DEFAULT_PARAMS.randomDot, density: 0 } });
    const m = createMask(p.width, p.height, 0);
    const out = renderStereogram(m, p);
    const s0 = separation(0, eyeSeparationPx(p.dpi, p.eyeSepInches), p.mu);
    const cx = Math.round(p.width / 2);
    // Background is white (density 0 → all background); dot centres are black.
    expect(pixel(out, cx - Math.round(s0 / 2), 24)).toEqual([0, 0, 0, 255]);
    expect(pixel(out, cx + Math.round(s0 / 2), 24)).toEqual([0, 0, 0, 255]);
    expect(pixel(out, cx, 50)).toEqual([255, 255, 255, 255]);
  });
});
