import { createMask } from '../mask/create';
import type { MaskBitmap } from '../mask/types';
import type { DepthMap } from './types';

const normalized = new WeakMap<DepthMap, DepthMap>();

/**
 * Min/max normalisation to 0..1 (flat maps become all zeros). The result is cached per input map
 * and shared between callers, so neither may be modified afterwards.
 */
export function normalizeDepth(d: DepthMap): DepthMap {
  const cached = normalized.get(d);
  if (cached) return cached;
  let min = Infinity;
  let max = -Infinity;
  for (const v of d.data) {
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const out = new Float32Array(d.data.length);
  const span = max - min;
  if (span > 0) for (let i = 0; i < out.length; i++) out[i] = Number.isFinite(d.data[i]) ? (d.data[i] - min) / span : 0;
  const result: DepthMap = { width: d.width, height: d.height, data: out };
  normalized.set(d, result);
  return result;
}

/** Bilinear resample of a depth map. */
export function resizeDepth(d: DepthMap, w: number, h: number): DepthMap {
  if (w === d.width && h === d.height) return { width: w, height: h, data: new Float32Array(d.data) };
  const out = new Float32Array(w * h);
  const sx = d.width / w;
  const sy = d.height / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(d.height - 1, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(d.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(d.width - 1, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(d.width - 1, x0 + 1);
      const tx = fx - x0;
      const a = d.data[y0 * d.width + x0];
      const b = d.data[y0 * d.width + x1];
      const c = d.data[y1 * d.width + x0];
      const e = d.data[y1 * d.width + x1];
      const top = a + (b - a) * tx;
      const bottom = c + (e - c) * tx;
      out[y * w + x] = top + (bottom - top) * ty;
    }
  }
  return { width: w, height: h, data: out };
}

/** Histogram of a normalised depth map over `bins` equal buckets in [0, 1]. */
export function depthHistogram(d: DepthMap, bins = 256): Uint32Array {
  const h = new Uint32Array(bins);
  for (const v of d.data) {
    const b = Math.min(bins - 1, Math.max(0, Math.floor(v * bins)));
    h[b]++;
  }
  return h;
}

export interface DepthToMaskOptions {
  /** Normalised depth (0..1) that maps to 255 (nearest). */
  near: number;
  /** Normalised depth that maps to 0 (farthest). */
  far: number;
  invert?: boolean;
  /** Where this bitmap is 0 the result is forced to 0 (e.g. a segmentation of the subject). */
  background?: MaskBitmap | null;
}

/** Per-pixel 0..1 ramp after clipping, inversion and background removal (shared by 8- and 16-bit output). */
function depthRamp(d: DepthMap, o: DepthToMaskOptions): Float32Array {
  const n = normalizeDepth(d);
  let near = o.near;
  let far = o.far;
  if (far > near) [near, far] = [far, near];
  const span = near - far;
  const out = new Float32Array(n.data.length);
  for (let i = 0; i < n.data.length; i++) {
    let t = span <= 0 ? (n.data[i] >= near ? 1 : 0) : (n.data[i] - far) / span;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (o.invert) t = 1 - t;
    out[i] = t;
  }
  const bg = o.background;
  if (bg && bg.width === d.width && bg.height === d.height) {
    for (let i = 0; i < out.length; i++) if (bg.data[i] === 0) out[i] = 0;
  }
  return out;
}

/**
 * Turns a depth map into a mask. Values are normalised, then linearly mapped so `near` → 255 and
 * `far` → 0 (clamped). `near` and `far` may be given in either order.
 */
export function depthToMask(d: DepthMap, o: DepthToMaskOptions): MaskBitmap {
  const ramp = depthRamp(d, o);
  const out = createMask(d.width, d.height);
  for (let i = 0; i < ramp.length; i++) out.data[i] = Math.round(ramp[i] * 255);
  return out;
}

/** Same mapping as `depthToMask` but with 16-bit precision, for lossless depth export. */
export function depthToMask16(d: DepthMap, o: DepthToMaskOptions): { width: number; height: number; data: Uint16Array } {
  const ramp = depthRamp(d, o);
  const data = new Uint16Array(ramp.length);
  for (let i = 0; i < ramp.length; i++) data[i] = Math.round(ramp[i] * 65535);
  return { width: d.width, height: d.height, data };
}
