import type { ObjMesh } from './parse';

/**
 * Software z-buffer rasteriser. `viewProj` is a 4×4 column-major matrix (three.js layout:
 * projectionMatrix × matrixWorldInverse). Returns NDC depth per pixel in [-1, 1] (smaller = nearer)
 * with `+Infinity` where nothing was drawn. No back-face culling; fragments outside the clip
 * volume are discarded.
 */
export function rasterizeDepth(mesh: ObjMesh, viewProj: ArrayLike<number>, width: number, height: number): Float32Array {
  const m = viewProj;
  const zbuf = new Float32Array(width * height).fill(Infinity);
  const n = mesh.positions.length / 3;
  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  const sz = new Float32Array(n);
  const ok = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const x = mesh.positions[i * 3];
    const y = mesh.positions[i * 3 + 1];
    const z = mesh.positions[i * 3 + 2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (!(cw > 1e-9)) continue; // behind the camera; the triangle is dropped
    ok[i] = 1;
    sx[i] = (cx / cw) * 0.5 * width + 0.5 * width;
    sy[i] = (1 - (cy / cw) * 0.5 - 0.5) * height;
    sz[i] = cz / cw;
  }

  const idx = mesh.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    if (!ok[a] || !ok[b] || !ok[c]) continue;
    const ax = sx[a], ay = sy[a], bx = sx[b], by = sy[b], cx = sx[c], cy = sy[c];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0 || !Number.isFinite(area)) continue;
    const invArea = 1 / area;
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
    if (minX > maxX || minY > maxY) continue;
    const za = sz[a], zb = sz[b], zc = sz[c];

    for (let py = minY; py <= maxY; py++) {
      const y = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const x = px + 0.5;
        // Barycentric weights via edge functions (sign-normalised by the triangle area).
        let w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) * invArea;
        let w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) * invArea;
        let w2 = 1 - w0 - w1;
        const eps = -1e-7;
        if (w0 < eps || w1 < eps || w2 < eps) continue;
        if (w0 < 0) w0 = 0;
        if (w1 < 0) w1 = 0;
        if (w2 < 0) w2 = 0;
        const z = w0 * za + w1 * zb + w2 * zc;
        if (z < -1 || z > 1) continue;
        const i = py * width + px;
        if (z < zbuf[i]) zbuf[i] = z;
      }
    }
  }
  return zbuf;
}
