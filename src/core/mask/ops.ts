import { cloneMask, createMask } from './create';
import type { MaskBitmap } from './types';

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

export interface LevelsOptions {
  inBlack: number;
  inWhite: number;
  outBlack: number;
  outWhite: number;
  /** > 1 brightens midtones, < 1 darkens. */
  gamma: number;
}

export const IDENTITY_LEVELS: LevelsOptions = { inBlack: 0, inWhite: 255, outBlack: 0, outWhite: 255, gamma: 1 };

export function isIdentityLevels(o: LevelsOptions): boolean {
  return o.inBlack === 0 && o.inWhite === 255 && o.outBlack === 0 && o.outWhite === 255 && o.gamma === 1;
}

export function levels(m: MaskBitmap, o: LevelsOptions): MaskBitmap {
  const lut = new Uint8ClampedArray(256);
  const inSpan = Math.max(1, o.inWhite - o.inBlack);
  const invGamma = 1 / Math.max(0.01, o.gamma);
  for (let v = 0; v < 256; v++) {
    let t = (v - o.inBlack) / inSpan;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    t = Math.pow(t, invGamma);
    lut[v] = Math.round(clamp255(o.outBlack + (o.outWhite - o.outBlack) * t));
  }
  const out = createMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) out.data[i] = lut[m.data[i]];
  return out;
}

export function invertMask(m: MaskBitmap): MaskBitmap {
  const out = createMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) out.data[i] = 255 - m.data[i];
  return out;
}

export function threshold(m: MaskBitmap, t: number): MaskBitmap {
  const out = createMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) out.data[i] = m.data[i] >= t ? 255 : 0;
  return out;
}

export function flipMask(m: MaskBitmap, axis: 'x' | 'y'): MaskBitmap {
  const out = createMask(m.width, m.height);
  const { width: w, height: h } = m;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = axis === 'x' ? w - 1 - x : x;
      const sy = axis === 'y' ? h - 1 - y : y;
      out.data[y * w + x] = m.data[sy * w + sx];
    }
  }
  return out;
}

/** One horizontal + one vertical box blur pass of radius r (running sums, edge-clamped). */
function boxBlurPass(src: Uint8ClampedArray | Float32Array, dst: Float32Array, w: number, h: number, r: number): void {
  const tmp = new Float32Array(w * h);
  const norm = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * norm;
      sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  // Vertical pass, walked row by row (one running sum per column) to stay cache-friendly.
  const sums = new Float64Array(w);
  for (let y = -r; y <= r; y++) {
    const row = Math.min(h - 1, Math.max(0, y)) * w;
    for (let x = 0; x < w; x++) sums[x] += tmp[row + x];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const entering = Math.min(h - 1, y + r + 1) * w;
    const leaving = Math.max(0, y - r) * w;
    for (let x = 0; x < w; x++) {
      dst[row + x] = sums[x] * norm;
      sums[x] += tmp[entering + x] - tmp[leaving + x];
    }
  }
}

/** Gaussian-like blur (three box passes). `radius` ≈ standard deviation in pixels. */
export function blurMask(m: MaskBitmap, radius: number): MaskBitmap {
  if (radius <= 0) return cloneMask(m);
  const out = createMask(m.width, m.height);
  const ideal = Math.sqrt((12 * radius * radius) / 3 + 1);
  const r = Math.max(1, Math.floor((ideal - 1) / 2));
  const a = new Float32Array(m.width * m.height);
  const b = new Float32Array(m.width * m.height);
  boxBlurPass(m.data, a, m.width, m.height, r);
  boxBlurPass(a, b, m.width, m.height, r);
  boxBlurPass(b, a, m.width, m.height, r);
  for (let i = 0; i < a.length; i++) out.data[i] = Math.round(a[i]);
  return out;
}

/**
 * Softens the silhouette without touching the interior: the coverage (value > 0) is blurred and
 * used as a ceiling. Background stays 0.
 */
export function feather(m: MaskBitmap, radius: number): MaskBitmap {
  if (radius <= 0) return cloneMask(m);
  const coverage = createMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) coverage.data[i] = m.data[i] > 0 ? 255 : 0;
  const soft = blurMask(coverage, radius);
  const out = createMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) out.data[i] = Math.min(m.data[i], soft.data[i]);
  return out;
}

export function histogram(m: MaskBitmap): Uint32Array {
  const h = new Uint32Array(256);
  for (let i = 0; i < m.data.length; i++) h[m.data[i]]++;
  return h;
}

/** Stretches the occupied value range to 0..255, ignoring `clipPercent` of pixels at each end. */
export function autoLevels(m: MaskBitmap, clipPercent = 0.5): MaskBitmap {
  const h = histogram(m);
  const total = m.data.length;
  const clip = (total * clipPercent) / 100;
  let lo = 0;
  let acc = 0;
  while (lo < 255 && acc + h[lo] <= clip) acc += h[lo++];
  let hi = 255;
  acc = 0;
  while (hi > lo && acc + h[hi] <= clip) acc += h[hi--];
  if (hi <= lo) return cloneMask(m);
  return levels(m, { inBlack: lo, inWhite: hi, outBlack: 0, outWhite: 255, gamma: 1 });
}
