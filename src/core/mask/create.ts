import type { MaskBitmap, RgbaBitmap } from './types';

export function createMask(width: number, height: number, fill = 0): MaskBitmap {
  const data = new Uint8ClampedArray(width * height);
  if (fill !== 0) data.fill(fill);
  return { width, height, data };
}

export function cloneMask(m: MaskBitmap): MaskBitmap {
  return { width: m.width, height: m.height, data: new Uint8ClampedArray(m.data) };
}

export function createRgba(width: number, height: number): RgbaBitmap {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function cloneRgba(img: RgbaBitmap): RgbaBitmap {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
}
