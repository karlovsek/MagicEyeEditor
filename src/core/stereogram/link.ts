import { separation } from './separation';

/**
 * Builds the `same[]` constraint array for one scanline following Thimbleby, Inglis & Witten
 * (1994), including the symmetric hidden-surface test. After the call, `same[x] === x` means the
 * pixel is unconstrained; otherwise `same[x] > x` and both pixels must share a colour.
 *
 * @param depthRow depth values z ∈ [0, 1] for the scanline (0 = far)
 * @param same     output, length === depthRow.length
 * @param y        scanline index (used to alternate rounding on odd lines)
 * @param E        eye separation in pixels
 * @param mu       depth of field parameter
 */
export function linkScanline(depthRow: Float32Array, same: Int32Array, y: number, E: number, mu: number): void {
  const maxX = depthRow.length;
  let rowMax = 0;
  for (let x = 0; x < maxX; x++) {
    same[x] = x;
    if (depthRow[x] > rowMax) rowMax = depthRow[x];
  }
  // Nothing in this row is nearer than `rowMax`, so sight lines past it can no longer be blocked.
  const ztEnd = Math.min(1, rowMax);

  for (let x = 0; x < maxX; x++) {
    const z = depthRow[x];
    const s = separation(z, E, mu);
    let left = x - ((s + (s & y & 1)) >> 1);
    let right = left + s;
    if (left < 0 || right >= maxX) continue;

    // Hidden-surface test: walk from z towards the viewer along the two lines of sight; if any
    // point on either line is in front of the surface, this point is not visible to both eyes.
    let visible = true;
    let t = 1;
    let zt = 0;
    do {
      zt = z + (2 * (2 - mu * z) * t) / (mu * E);
      visible = depthRow[left] < zt && depthRow[right] < zt;
      t++;
    } while (visible && zt < ztEnd);
    if (!visible) continue;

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
