import { separation } from './separation';

/** What `linkScanline` needs to know about each of the 256 mask levels; computed once per render. */
export interface LevelGeometry {
  /** Depth z ∈ [0, 1] (0 = far). */
  z: Float32Array;
  /** Stereo separation in pixels. */
  sep: Int32Array;
  /** Both end points of a constraint must be farther than this for the point to count as visible. */
  sightLimit: Float64Array;
}

/**
 * @param z  depth of each mask level
 * @param E  eye separation in pixels
 * @param mu depth of field parameter
 */
export function levelGeometry(z: Float32Array, E: number, mu: number): LevelGeometry {
  const sep = new Int32Array(z.length);
  const sightLimit = new Float64Array(z.length);
  for (let v = 0; v < z.length; v++) {
    sep[v] = separation(z[v], E, mu);
    // The line of sight one step in front of the surface. Later steps only move nearer to the viewer
    // while the two end points stay the same, so this first one decides.
    sightLimit[v] = z[v] + (2 * (2 - mu * z[v])) / (mu * E);
  }
  return { z, sep, sightLimit };
}

/**
 * Builds the `same[]` constraint array for one scanline following Thimbleby, Inglis & Witten
 * (1994), including a symmetric visibility test. After the call, `same[x] === x` means the
 * pixel is unconstrained; otherwise `same[x] > x` and both pixels must share a colour.
 *
 * @param levels   mask levels for the scanline
 * @param same     output, length === levels.length
 * @param y        scanline index (used to alternate rounding on odd lines)
 * @param geometry per-level depth, separation and sight limit
 */
export function linkScanline(levels: Uint8ClampedArray, same: Int32Array, y: number, geometry: LevelGeometry): void {
  const { z, sep, sightLimit } = geometry;
  const maxX = levels.length;
  for (let x = 0; x < maxX; x++) same[x] = x;

  for (let x = 0; x < maxX; x++) {
    const level = levels[x];
    const s = sep[level];
    let left = x - ((s + (s & y & 1)) >> 1);
    let right = left + s;
    if (left < 0 || right >= maxX) continue;

    // Skip points whose end points are not both behind the line of sight.
    const limit = sightLimit[level];
    if (!(z[levels[left]] < limit && z[levels[right]] < limit)) continue;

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
