import { createRgba } from './create';
import { clipRect, type Rect } from './draw';
import type { RgbaBitmap } from './types';

/** Copies the clipped rectangle out of an RGBA image. Returns the source copy when nothing is clipped. */
export function cropRgba(img: RgbaBitmap, rect: Rect | null): RgbaBitmap {
  const r = rect ? clipRect({ x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) }, img.width, img.height) : null;
  if (!r) return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  const out = createRgba(r.w, r.h);
  for (let y = 0; y < r.h; y++) {
    const src = ((r.y + y) * img.width + r.x) * 4;
    out.data.set(img.data.subarray(src, src + r.w * 4), y * r.w * 4);
  }
  return out;
}
