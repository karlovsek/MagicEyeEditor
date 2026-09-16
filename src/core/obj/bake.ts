import { createMask } from '../mask/create';
import type { MaskBitmap } from '../mask/types';

export interface BakeOptions {
  /** Depth value (NDC for orthographic, eye distance for perspective) that maps to 255. */
  near?: number;
  /** Depth value that maps to 1. */
  far?: number;
  /** When set, NDC depth is linearised to eye distance with these camera planes first. */
  perspective?: { near: number; far: number };
  invert?: boolean;
}

export interface BakeResult {
  mask: MaskBitmap;
  /** Nearest covered depth found in the buffer (after linearisation). */
  autoNear: number;
  /** Farthest covered depth. */
  autoFar: number;
}

/** Converts a z-buffer into a mask: covered pixels ramp 255 (near) → 1 (far); empty pixels are 0. */
export function depthBufferToMask(z: Float32Array, width: number, height: number, o: BakeOptions): BakeResult {
  const mask = createMask(width, height);
  const depth = new Float32Array(z.length);
  let autoNear = Infinity;
  let autoFar = -Infinity;
  for (let i = 0; i < z.length; i++) {
    const v = z[i];
    if (!Number.isFinite(v)) {
      depth[i] = Infinity;
      continue;
    }
    let d = v;
    if (o.perspective) {
      const { near: n, far: f } = o.perspective;
      d = (2 * f * n) / (f + n - v * (f - n));
    }
    depth[i] = d;
    if (d < autoNear) autoNear = d;
    if (d > autoFar) autoFar = d;
  }
  if (!Number.isFinite(autoNear)) return { mask, autoNear: 0, autoFar: 1 };

  const near = o.near ?? autoNear;
  const far = o.far ?? autoFar;
  const span = far - near;
  for (let i = 0; i < depth.length; i++) {
    const d = depth[i];
    if (!Number.isFinite(d)) continue;
    let t = span === 0 ? 1 : (far - d) / span;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (o.invert) t = 1 - t;
    mask.data[i] = Math.round(1 + 254 * t);
  }
  return { mask, autoNear, autoFar };
}
