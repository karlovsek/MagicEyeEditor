import type { RgbaBitmap } from '../mask/types';
import { resizeRgba } from '../mask/resize';
import { mulberry32 } from './prng';
import type { RandomDotParams } from './types';

/** Writes the RGBA colour for pixel (x, y) into `out` at byte offset `o`. */
export type PixelSource = (x: number, y: number, out: Uint8ClampedArray, o: number) => void;

export function parseHexColor(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function randomDotSource(p: RandomDotParams): PixelSource {
  const rng = mulberry32(p.seed);
  const fg = parseHexColor(p.foreground);
  const bg = parseHexColor(p.background);
  const palette = (p.palette.length ? p.palette : [p.foreground]).map(parseHexColor);
  const density = Math.min(1, Math.max(0, p.density));
  return (_x, _y, out, o) => {
    let c: [number, number, number];
    if (rng() < density) {
      c = p.colored ? palette[Math.min(palette.length - 1, Math.floor(rng() * palette.length))] : fg;
    } else {
      c = bg;
    }
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
    out[o + 3] = 255;
  };
}

/** Tiles `tile` after resampling it to `tileW` pixels wide (aspect preserved). */
export function patternSource(tile: RgbaBitmap, tileW: number): PixelSource {
  const w = Math.max(1, Math.round(tileW));
  const h = Math.max(1, Math.round((tile.height * w) / tile.width));
  const scaled = resizeRgba(tile, w, h);
  const d = scaled.data;
  return (x, y, out, o) => {
    const tx = ((x % w) + w) % w;
    const ty = ((y % h) + h) % h;
    const i = (ty * w + tx) * 4;
    out[o] = d[i];
    out[o + 1] = d[i + 1];
    out[o + 2] = d[i + 2];
    out[o + 3] = 255;
  };
}
