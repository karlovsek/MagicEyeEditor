import type { MaskBitmap } from '../mask/types';
import { createMask } from '../mask/create';
import { distanceTransform } from './distance';
import type { DepthStyle } from './types';

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Turns a coverage mask (anti-aliased shape, 0 = outside, 255 = fully inside) into a depth mask
 * using the chosen style. Coverage scales the result so edges stay smooth.
 */
export function applyDepthStyle(shape: MaskBitmap, style: DepthStyle): MaskBitmap {
  const { width: w, height: h } = shape;
  const out = createMask(w, h);
  const n = w * h;

  if (style.kind === 'flat') {
    for (let i = 0; i < n; i++) out.data[i] = Math.round((shape.data[i] / 255) * clamp255(style.level));
    return out;
  }

  if (style.kind === 'gradient') {
    // Bounding box of the shape drives the gradient so it always spans the visible text.
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (shape.data[y * w + x] >= 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return out;
    const span = style.direction === 'vertical' ? Math.max(1, maxY - minY) : Math.max(1, maxX - minX);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const c = shape.data[i];
        if (c === 0) continue;
        const t = Math.min(1, Math.max(0, ((style.direction === 'vertical' ? y - minY : x - minX) as number) / span));
        const v = style.from + (style.to - style.from) * t;
        out.data[i] = Math.round((c / 255) * clamp255(v));
      }
    }
    return out;
  }

  // Bevel: distance to the outside, shaped by the profile, capped at the plateau.
  const dist = distanceTransform(shape);
  const radius = Math.max(1e-6, style.radius);
  for (let i = 0; i < n; i++) {
    const c = shape.data[i];
    if (c === 0) continue;
    const t = Math.min(1, dist[i] / radius);
    const profile = style.profile === 'round' ? Math.sqrt(1 - (1 - t) * (1 - t)) : t;
    out.data[i] = Math.round((c / 255) * clamp255(style.plateau) * profile);
  }
  return out;
}
