import { separation } from './separation';

/** What `linkScanline` needs to know about each of the 256 mask levels; computed once per render. */
export interface LevelGeometry {
  /** No surface farther to the side than this many pixels can block a line of sight. */
  reach: number;
  /** Depth z ∈ [0, 1] (0 = far). */
  z: Float32Array;
  /** Stereo separation in pixels. */
  sep: Int32Array;
  /** How much nearer to the viewer the two lines of sight get for each pixel to the side. */
  sightStep: Float64Array;
}

/**
 * @param z  depth of each mask level
 * @param E  eye separation in pixels
 * @param mu depth of field parameter
 */
export function levelGeometry(z: Float32Array, E: number, mu: number): LevelGeometry {
  const sep = new Int32Array(z.length);
  const sightStep = new Float64Array(z.length);
  for (let v = 0; v < z.length; v++) {
    sep[v] = separation(z[v], E, mu);
    sightStep[v] = (2 * (2 - mu * z[v])) / (mu * E);
  }
  const reach = Math.ceil(Math.max(...z) / Math.min(...sightStep));
  return { reach, z, sep, sightStep };
}

const BLOCK_SHIFT = 5;

/** For each block of 32 pixels, the nearest depth within `reach` pixels of any pixel in the block. */
function nearestAround(levels: Uint8ClampedArray, { z, reach }: LevelGeometry): Float32Array {
  const blocks = new Float32Array((levels.length >> BLOCK_SHIFT) + 1);
  for (let x = 0; x < levels.length; x++) {
    const zx = z[levels[x]];
    if (zx > blocks[x >> BLOCK_SHIFT]) blocks[x >> BLOCK_SHIFT] = zx;
  }
  const side = Math.ceil(reach / (1 << BLOCK_SHIFT));
  return blocks.map((_, b) => {
    let nearest = 0;
    const end = Math.min(blocks.length - 1, b + side);
    for (let i = Math.max(0, b - side); i <= end; i++) if (blocks[i] > nearest) nearest = blocks[i];
    return nearest;
  });
}

/**
 * Builds the `same[]` constraint array for one scanline following Thimbleby, Inglis & Witten
 * (1994), including the symmetric hidden-surface test. After the call, `same[x] === x` means the
 * pixel is unconstrained; otherwise `same[x] > x` and both pixels must share a colour.
 *
 * @param levels   mask levels for the scanline
 * @param same     output, length === levels.length
 * @param y        scanline index (used to alternate rounding on odd lines)
 * @param geometry per-level depth, separation and sight step
 */
export function linkScanline(levels: Uint8ClampedArray, same: Int32Array, y: number, geometry: LevelGeometry): void {
  const { z, sep, sightStep } = geometry;
  const maxX = levels.length;
  const around = nearestAround(levels, geometry);
  for (let x = 0; x < maxX; x++) same[x] = x;

  for (let x = 0; x < maxX; x++) {
    const level = levels[x];
    const s = sep[level];
    let left = x - ((s + (s & y & 1)) >> 1);
    let right = left + s;
    if (left < 0 || right >= maxX) continue;

    // Hidden-surface test: follow both lines of sight from the point towards the viewer. If the
    // surface next to it reaches one of them, only one eye sees the point and it stays free. Past
    // the nearest depth in the neighbourhood nothing can be in the way.
    const nearest = around[x >> BLOCK_SHIFT];
    const step = sightStep[level];
    let sight = z[level] + step;
    let t = 1;
    while (sight <= nearest && z[levels[x - t]] < sight && z[levels[x + t]] < sight) {
      t++;
      sight = z[level] + step * t;
    }
    if (sight <= nearest) continue;

    // Union the two constraints, keeping the chain sorted left → right.
    let l = same[left];
    while (l !== left && l !== right) {
      if (l < right) {
        left = l;
        l = same[left];
      } else {
        same[left] = right;
        left = right;
        l = same[left];
        right = l;
      }
    }
    same[left] = right;
  }
}
