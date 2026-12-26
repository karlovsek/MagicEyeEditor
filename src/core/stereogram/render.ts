import type { MaskBitmap, RgbaBitmap } from '../mask/types';
import { fitMask } from '../mask/resize';
import { levelGeometry, linkScanline } from './link';
import { eyeSeparationPx, separation } from './separation';
import { patternTile, randomDotSource } from './sources';
import type { StereogramParams } from './types';

export interface PreparedDepth {
  /** Mask fitted to the output size, one level per pixel. Read-only: may be the caller's own data. */
  levels: Uint8ClampedArray;
  /** z ∈ [0, 1] for each of the 256 mask levels. */
  z: Float32Array;
}

/**
 * Fits the mask to the output size and maps its levels to z ∈ [0, 1], applying the depth range,
 * inversion and cross-eyed flip.
 */
export function prepareDepth(mask: MaskBitmap, p: StereogramParams): PreparedDepth {
  const sameSize = mask.width === p.width && mask.height === p.height;
  const fitted = sameSize ? mask : fitMask(mask, p.width, p.height, p.fit, 0);
  const lo = Math.min(1, Math.max(0, p.depthMin));
  const hi = Math.min(1, Math.max(0, p.depthMax));
  const cross = p.viewing === 'cross-eyed';
  const depths = new Float32Array(256);
  for (let level = 0; level < 256; level++) {
    let v = level / 255;
    if (p.invertDepth) v = 1 - v;
    let z = lo + (hi - lo) * v;
    if (cross) z = 1 - z;
    depths[level] = z < 0 ? 0 : z > 1 ? 1 : z;
  }
  return { levels: fitted.data, z: depths };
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
  const { levels, z } = prepareDepth(mask, p);
  const geometry = levelGeometry(z, E, p.mu);

  const tile =
    p.mode === 'pattern' && pattern ? patternTile(pattern, Math.max(2, Math.round(s0 * p.pattern.tileScale))) : null;
  const nextDot = randomDotSource(p.randomDot);

  const out = new Uint8ClampedArray(w * h * 4);
  const pixels = new Uint32Array(out.buffer);
  const same = new Int32Array(w);

  for (let y = 0; y < h; y++) {
    const base = y * w;
    linkScanline(levels.subarray(base, base + w), same, y, geometry);
    // Right to left, so the pixel a constraint points at is already painted.
    if (tile) {
      const tileRow = (y % tile.height) * tile.width;
      for (let x = w - 1; x >= 0; x--) {
        const link = same[x];
        pixels[base + x] = link === x ? tile.pixels[tileRow + (x % tile.width)] : pixels[base + link];
      }
    } else {
      for (let x = w - 1; x >= 0; x--) {
        const link = same[x];
        pixels[base + x] = link === x ? nextDot() : pixels[base + link];
      }
    }
  }

  const img: RgbaBitmap = { width: w, height: h, data: out };
  if (p.helperDots) drawHelperDots(img, s0);
  return img;
}
