import type { MaskBitmap, RgbaBitmap } from '../mask/types';
import { fitMask } from '../mask/resize';
import { linkScanline } from './link';
import { eyeSeparationPx, separation } from './separation';
import { patternSource, randomDotSource, type PixelSource } from './sources';
import type { StereogramParams } from './types';

/**
 * Fits the mask to the output size and converts it to z ∈ [0, 1] per pixel, applying the depth
 * range, inversion and cross-eyed flip.
 */
export function prepareDepth(mask: MaskBitmap, p: StereogramParams): Float32Array {
  const fitted = fitMask(mask, p.width, p.height, p.fit, 0);
  const n = p.width * p.height;
  const out = new Float32Array(n);
  const lo = Math.min(1, Math.max(0, p.depthMin));
  const hi = Math.min(1, Math.max(0, p.depthMax));
  const cross = p.viewing === 'cross-eyed';
  for (let i = 0; i < n; i++) {
    let v = fitted.data[i] / 255;
    if (p.invertDepth) v = 1 - v;
    let z = lo + (hi - lo) * v;
    if (cross) z = 1 - z;
    out[i] = z < 0 ? 0 : z > 1 ? 1 : z;
  }
  return out;
}

export function farSeparation(p: StereogramParams): number {
  return separation(0, eyeSeparationPx(p.dpi, p.eyeSepInches), p.mu);
}

/** Draws two small alignment dots above the image centre, separated by `sepPx`. */
export function drawHelperDots(out: RgbaBitmap, sepPx: number, y = 24, radius = 5): void {
  const cx = Math.round(out.width / 2);
  const centres = [cx - Math.round(sepPx / 2), cx + Math.round(sepPx / 2)];
  const ring = radius + 2;
  for (const dx of centres) {
    for (let yy = y - ring; yy <= y + ring; yy++) {
      if (yy < 0 || yy >= out.height) continue;
      for (let xx = dx - ring; xx <= dx + ring; xx++) {
        if (xx < 0 || xx >= out.width) continue;
        const d2 = (xx - dx) * (xx - dx) + (yy - y) * (yy - y);
        if (d2 > ring * ring) continue;
        const o = (yy * out.width + xx) * 4;
        const v = d2 <= radius * radius ? 0 : 255;
        out.data[o] = v;
        out.data[o + 1] = v;
        out.data[o + 2] = v;
        out.data[o + 3] = 255;
      }
    }
  }
}

export function renderStereogram(mask: MaskBitmap, p: StereogramParams, pattern?: RgbaBitmap | null): RgbaBitmap {
  const w = p.width;
  const h = p.height;
  const E = eyeSeparationPx(p.dpi, p.eyeSepInches);
  const s0 = separation(0, E, p.mu);
  const depth = prepareDepth(mask, p);

  const source: PixelSource =
    p.mode === 'pattern' && pattern
      ? patternSource(pattern, Math.max(2, Math.round(s0 * p.pattern.tileScale)))
      : randomDotSource(p.randomDot);

  const out = new Uint8ClampedArray(w * h * 4);
  const same = new Int32Array(w);
  const row = new Float32Array(w);

  for (let y = 0; y < h; y++) {
    row.set(depth.subarray(y * w, (y + 1) * w));
    linkScanline(row, same, y, E, p.mu);
    const base = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const o = (base + x) * 4;
      if (same[x] === x) {
        source(x, y, out, o);
      } else {
        const q = (base + same[x]) * 4;
        out[o] = out[q];
        out[o + 1] = out[q + 1];
        out[o + 2] = out[q + 2];
        out[o + 3] = 255;
      }
    }
  }

  const img: RgbaBitmap = { width: w, height: h, data: out };
  if (p.helperDots) drawHelperDots(img, s0);
  return img;
}
