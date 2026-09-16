import { createMask } from './create';
import type { MaskBitmap } from './types';

/** One horizontal + one vertical box blur pass of radius r (running sums, edge-clamped). */
function boxBlurPass(src: Uint8ClampedArray | Float32Array, dst: Float32Array, w: number, h: number, r: number): void {
  const tmp = new Float32Array(w * h);
  const norm = 1 / (2 * r + 1);
  // Horizontal.
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * norm;
      const add = src[row + Math.min(w - 1, x + r + 1)];
      const sub = src[row + Math.max(0, x - r)];
      sum += add - sub;
    }
  }
  // Vertical.
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * norm;
      const add = tmp[Math.min(h - 1, y + r + 1) * w + x];
      const sub = tmp[Math.max(0, y - r) * w + x];
      sum += add - sub;
    }
  }
}

/** Gaussian-like blur (three box passes). `radius` ≈ standard deviation in pixels. */
export function blurMask(m: MaskBitmap, radius: number): MaskBitmap {
  const out = createMask(m.width, m.height);
  if (radius <= 0) {
    out.data.set(m.data);
    return out;
  }
  // Ideal box width for 3 passes approximating a gaussian of sigma = radius.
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
