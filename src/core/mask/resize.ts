import { createMask, createRgba } from './create';
import type { MaskBitmap, RgbaBitmap } from './types';

export type FitMode = 'contain' | 'cover' | 'stretch';
export type ResampleMethod = 'nearest' | 'bilinear';

export function resizeMask(m: MaskBitmap, w: number, h: number, method: ResampleMethod = 'bilinear'): MaskBitmap {
  if (w === m.width && h === m.height) return { width: w, height: h, data: new Uint8ClampedArray(m.data) };
  const out = createMask(w, h);
  const sx = m.width / w;
  const sy = m.height / h;
  if (method === 'nearest') {
    for (let y = 0; y < h; y++) {
      const syy = Math.min(m.height - 1, Math.floor((y + 0.5) * sy));
      for (let x = 0; x < w; x++) {
        const sxx = Math.min(m.width - 1, Math.floor((x + 0.5) * sx));
        out.data[y * w + x] = m.data[syy * m.width + sxx];
      }
    }
    return out;
  }
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(m.height - 1, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(m.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(m.width - 1, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(m.width - 1, x0 + 1);
      const tx = fx - x0;
      const a = m.data[y0 * m.width + x0];
      const b = m.data[y0 * m.width + x1];
      const c = m.data[y1 * m.width + x0];
      const d = m.data[y1 * m.width + x1];
      const top = a + (b - a) * tx;
      const bottom = c + (d - c) * tx;
      out.data[y * w + x] = Math.round(top + (bottom - top) * ty);
    }
  }
  return out;
}

export function resizeRgba(img: RgbaBitmap, w: number, h: number): RgbaBitmap {
  if (w === img.width && h === img.height) return { width: w, height: h, data: new Uint8ClampedArray(img.data) };
  const out = createRgba(w, h);
  const sx = img.width / w;
  const sy = img.height / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(img.height - 1, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(img.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(img.width - 1, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(img.width - 1, x0 + 1);
      const tx = fx - x0;
      const o = (y * w + x) * 4;
      const ia = (y0 * img.width + x0) * 4;
      const ib = (y0 * img.width + x1) * 4;
      const ic = (y1 * img.width + x0) * 4;
      const id = (y1 * img.width + x1) * 4;
      for (let ch = 0; ch < 4; ch++) {
        const top = img.data[ia + ch] + (img.data[ib + ch] - img.data[ia + ch]) * tx;
        const bottom = img.data[ic + ch] + (img.data[id + ch] - img.data[ic + ch]) * tx;
        out.data[o + ch] = Math.round(top + (bottom - top) * ty);
      }
    }
  }
  return out;
}

/** Copies `src` into a new `w × h` mask at integer offset (dx, dy), clipping as needed. */
export function blitMask(src: MaskBitmap, w: number, h: number, dx: number, dy: number, bg = 0): MaskBitmap {
  const out = createMask(w, h, bg);
  const x0 = Math.max(0, dx);
  const y0 = Math.max(0, dy);
  const x1 = Math.min(w, dx + src.width);
  const y1 = Math.min(h, dy + src.height);
  for (let y = y0; y < y1; y++) {
    const srcRow = (y - dy) * src.width;
    const dstRow = y * w;
    out.data.set(src.data.subarray(srcRow + (x0 - dx), srcRow + (x1 - dx)), dstRow + x0);
  }
  return out;
}

export function fitMask(m: MaskBitmap, w: number, h: number, mode: FitMode = 'contain', bg = 0): MaskBitmap {
  if (m.width === w && m.height === h) return { width: w, height: h, data: new Uint8ClampedArray(m.data) };
  if (mode === 'stretch') return resizeMask(m, w, h);
  const scale = mode === 'contain' ? Math.min(w / m.width, h / m.height) : Math.max(w / m.width, h / m.height);
  const sw = Math.max(1, Math.round(m.width * scale));
  const sh = Math.max(1, Math.round(m.height * scale));
  const scaled = resizeMask(m, sw, sh);
  const dx = Math.round((w - sw) / 2);
  const dy = Math.round((h - sh) / 2);
  return blitMask(scaled, w, h, dx, dy, bg);
}
