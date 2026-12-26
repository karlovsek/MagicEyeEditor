import type { RgbaBitmap } from '../mask/types';
import { resizeRgba } from '../mask/resize';
import { mulberry32 } from './prng';
import type { RandomDotParams } from './types';

export function parseHexColor(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Opaque RGBA pixel as one 32-bit value in memory order, so whole pixels can be copied at once. */
function packRgb([r, g, b]: [number, number, number]): number {
  return new Uint32Array(new Uint8Array([r, g, b, 255]).buffer)[0];
}

/** Returns a generator of packed dot colours. The sequence depends only on the parameters. */
export function randomDotSource(p: RandomDotParams): () => number {
  const rng = mulberry32(p.seed);
  const fg = packRgb(parseHexColor(p.foreground));
  const bg = packRgb(parseHexColor(p.background));
  const palette = (p.palette.length ? p.palette : [p.foreground]).map((hex) => packRgb(parseHexColor(hex)));
  const density = Math.min(1, Math.max(0, p.density));
  return () => {
    if (rng() >= density) return bg;
    return p.colored ? palette[Math.min(palette.length - 1, Math.floor(rng() * palette.length))] : fg;
  };
}

export interface PatternTile {
  width: number;
  height: number;
  /** Packed opaque pixels, row-major. */
  pixels: Uint32Array;
}

/** Resamples `tile` to `tileW` pixels wide (aspect preserved) and makes it opaque. */
export function patternTile(tile: RgbaBitmap, tileW: number): PatternTile {
  const width = Math.max(1, Math.round(tileW));
  const height = Math.max(1, Math.round((tile.height * width) / tile.width));
  const { data } = resizeRgba(tile, width, height);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { width, height, pixels: new Uint32Array(data.buffer, data.byteOffset, width * height) };
}
