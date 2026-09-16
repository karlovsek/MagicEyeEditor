import { decode, encode } from 'fast-png';
import type { MaskBitmap, RgbaBitmap } from '../mask/types';
import { createMask, createRgba } from '../mask/create';

export function encodeMaskPng(m: MaskBitmap): Uint8Array {
  return encode({
    width: m.width,
    height: m.height,
    data: new Uint8Array(m.data.buffer, m.data.byteOffset, m.data.length),
    channels: 1,
    depth: 8,
  });
}

export function encodeDepthPng16(d: { width: number; height: number; data: Uint16Array }): Uint8Array {
  return encode({ width: d.width, height: d.height, data: d.data, channels: 1, depth: 16 });
}

export function encodeRgbaPng(img: RgbaBitmap): Uint8Array {
  return encode({
    width: img.width,
    height: img.height,
    data: new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.length),
    channels: 4,
    depth: 8,
  });
}

/** Decodes any PNG (1–4 channels, 8/16-bit, palette) to RGBA. */
export function decodePngToRgba(bytes: Uint8Array): RgbaBitmap {
  const png = decode(bytes);
  const { width, height, channels } = png;
  const out = createRgba(width, height);
  const n = width * height;
  const is16 = png.depth === 16;
  const src = png.data;
  const sample = (i: number) => (is16 ? src[i] >> 8 : src[i]);

  if (png.palette) {
    const pal = png.palette;
    for (let i = 0; i < n; i++) {
      const idx = src[i];
      const c = pal[idx] ?? [0, 0, 0];
      const o = i * 4;
      out.data[o] = c[0];
      out.data[o + 1] = c[1];
      out.data[o + 2] = c[2];
      out.data[o + 3] = c.length > 3 ? (c[3] as number) : 255;
    }
    return out;
  }

  for (let i = 0; i < n; i++) {
    const s = i * channels;
    const o = i * 4;
    switch (channels) {
      case 1:
        out.data[o] = out.data[o + 1] = out.data[o + 2] = sample(s);
        out.data[o + 3] = 255;
        break;
      case 2:
        out.data[o] = out.data[o + 1] = out.data[o + 2] = sample(s);
        out.data[o + 3] = sample(s + 1);
        break;
      case 3:
        out.data[o] = sample(s);
        out.data[o + 1] = sample(s + 1);
        out.data[o + 2] = sample(s + 2);
        out.data[o + 3] = 255;
        break;
      default:
        out.data[o] = sample(s);
        out.data[o + 1] = sample(s + 1);
        out.data[o + 2] = sample(s + 2);
        out.data[o + 3] = sample(s + 3);
    }
  }
  return out;
}

/** Decodes a PNG to an 8-bit mask: gray channel directly, otherwise Rec. 601 luminance. */
export function decodePngToMask(bytes: Uint8Array): MaskBitmap {
  const png = decode(bytes);
  const { width, height, channels } = png;
  const is16 = png.depth === 16;
  if (!png.palette && (channels === 1 || channels === 2)) {
    const out = createMask(width, height);
    const n = width * height;
    for (let i = 0; i < n; i++) {
      const v = png.data[i * channels];
      out.data[i] = is16 ? v >> 8 : v;
    }
    return out;
  }
  const rgba = decodePngToRgba(bytes);
  const out = createMask(width, height);
  const n = width * height;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out.data[i] = Math.round(0.299 * rgba.data[o] + 0.587 * rgba.data[o + 1] + 0.114 * rgba.data[o + 2]);
  }
  return out;
}
