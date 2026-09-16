import type { MaskBitmap } from '../mask/types';

const INF = 1e20;

/** 1-D squared Euclidean distance transform (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/**
 * Euclidean distance from every inside pixel (value >= threshold) to the nearest outside pixel.
 * Pixels outside the image count as outside, so shapes touching the border still get a bevel.
 * Outside pixels return 0.
 */
export function distanceTransform(mask: MaskBitmap, threshold = 128): Float32Array {
  const w = mask.width;
  const h = mask.height;
  const pw = w + 2;
  const ph = h + 2;
  // Padded grid: 0 outside, INF inside.
  const grid = new Float64Array(pw * ph);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) grid[(y + 1) * pw + (x + 1)] = mask.data[y * w + x] >= threshold ? INF : 0;
  }
  const n = Math.max(pw, ph);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);

  // Columns.
  for (let x = 0; x < pw; x++) {
    for (let y = 0; y < ph; y++) f[y] = grid[y * pw + x];
    edt1d(f, ph, d, v, z);
    for (let y = 0; y < ph; y++) grid[y * pw + x] = d[y];
  }
  // Rows.
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) f[x] = grid[y * pw + x];
    edt1d(f, pw, d, v, z);
    for (let x = 0; x < pw; x++) grid[y * pw + x] = d[x];
  }

  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sq = grid[(y + 1) * pw + (x + 1)];
      out[y * w + x] = sq >= INF ? 0 : Math.sqrt(sq);
    }
  }
  return out;
}
