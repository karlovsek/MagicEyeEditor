import { createMask, createRgba } from './create';
import type { MaskBitmap, RgbaBitmap } from './types';

/** Luminance (Rec. 601) of an RGBA image → grayscale mask. Alpha is ignored. */
export function maskFromRgba(img: RgbaBitmap): MaskBitmap {
  const out = createMask(img.width, img.height);
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out.data[i] = Math.round(0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]);
  }
  return out;
}

export function maskToRgba(m: MaskBitmap): RgbaBitmap {
  const out = createRgba(m.width, m.height);
  const n = m.width * m.height;
  for (let i = 0; i < n; i++) {
    const v = m.data[i];
    const o = i * 4;
    out.data[o] = v;
    out.data[o + 1] = v;
    out.data[o + 2] = v;
    out.data[o + 3] = 255;
  }
  return out;
}
