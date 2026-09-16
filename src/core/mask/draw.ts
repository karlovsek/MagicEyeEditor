import type { MaskBitmap } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Clips to the image; returns null when nothing remains. */
export function clipRect(r: Rect, width: number, height: number): Rect | null {
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(width, r.x + r.w);
  const y1 = Math.min(height, r.y + r.h);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const clamp255 = (v: number) => Math.round(v < 0 ? 0 : v > 255 ? 255 : v);

/** Fills the half-open rectangle [x0,x1) × [y0,y1); corners may be given in any order. */
export function fillRect(m: MaskBitmap, x0: number, y0: number, x1: number, y1: number, value: number): Rect | null {
  const rx = Math.min(x0, x1);
  const ry = Math.min(y0, y1);
  const r = clipRect({ x: Math.floor(rx), y: Math.floor(ry), w: Math.ceil(Math.abs(x1 - x0)), h: Math.ceil(Math.abs(y1 - y0)) }, m.width, m.height);
  if (!r) return null;
  const v = clamp255(value);
  for (let y = r.y; y < r.y + r.h; y++) m.data.fill(v, y * m.width + r.x, y * m.width + r.x + r.w);
  return r;
}

export function fillEllipse(m: MaskBitmap, cx: number, cy: number, rx: number, ry: number, value: number): Rect | null {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx < 0.5 || ry < 0.5) return null;
  const v = clamp255(value);
  const y0 = Math.max(0, Math.ceil(cy - ry));
  const y1 = Math.min(m.height - 1, Math.floor(cy + ry));
  let dirty: Rect | null = null;
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    const span = rx * Math.sqrt(Math.max(0, 1 - dy * dy));
    const xa = Math.max(0, Math.ceil(cx - span));
    const xb = Math.min(m.width - 1, Math.floor(cx + span));
    if (xb < xa) continue;
    m.data.fill(v, y * m.width + xa, y * m.width + xb + 1);
    dirty = unionRect(dirty, { x: xa, y, w: xb - xa + 1, h: 1 });
  }
  return dirty;
}

/** Even-odd scanline polygon fill. */
export function fillPolygon(m: MaskBitmap, pts: Point[], value: number): Rect | null {
  if (pts.length < 3) return null;
  const v = clamp255(value);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const y0 = Math.max(0, Math.ceil(minY));
  const y1 = Math.min(m.height - 1, Math.floor(maxY));
  let dirty: Rect | null = null;
  const xs: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i];
      const b = pts[j];
      if (a.y < sy !== b.y < sy) xs.push(a.x + ((sy - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(m.width - 1, Math.floor(xs[k + 1] - 0.5));
      if (xb < xa) continue;
      m.data.fill(v, y * m.width + xa, y * m.width + xb + 1);
      dirty = unionRect(dirty, { x: xa, y, w: xb - xa + 1, h: 1 });
    }
  }
  return dirty;
}

/** 4-connected flood fill of pixels within `tolerance` of the seed value. */
export function floodFill(m: MaskBitmap, x: number, y: number, value: number, tolerance: number): Rect | null {
  x = Math.floor(x);
  y = Math.floor(y);
  const { width: w, height: h, data } = m;
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  const target = data[y * w + x];
  const v = clamp255(value);
  const visited = new Uint8Array(w * h);
  const stack: number[] = [y * w + x];
  visited[y * w + x] = 1;
  let dirty: Rect | null = null;
  while (stack.length) {
    const i = stack.pop()!;
    if (Math.abs(data[i] - target) > tolerance) continue;
    data[i] = v;
    const px = i % w;
    const py = (i - px) / w;
    dirty = unionRect(dirty, { x: px, y: py, w: 1, h: 1 });
    if (px > 0 && !visited[i - 1]) (visited[i - 1] = 1), stack.push(i - 1);
    if (px < w - 1 && !visited[i + 1]) (visited[i + 1] = 1), stack.push(i + 1);
    if (py > 0 && !visited[i - w]) (visited[i - w] = 1), stack.push(i - w);
    if (py < h - 1 && !visited[i + w]) (visited[i + w] = 1), stack.push(i + w);
  }
  return dirty;
}

export interface GradientSpec {
  type: 'linear' | 'radial';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  from: number;
  to: number;
  region?: Rect;
}

export function drawGradient(m: MaskBitmap, g: GradientSpec): Rect | null {
  const r = clipRect(g.region ?? { x: 0, y: 0, w: m.width, h: m.height }, m.width, m.height);
  if (!r) return null;
  const dx = g.x1 - g.x0;
  const dy = g.y1 - g.y0;
  const len2 = dx * dx + dy * dy;
  const len = Math.sqrt(len2);
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      let t: number;
      if (g.type === 'linear') t = len2 === 0 ? 1 : ((x - g.x0) * dx + (y - g.y0) * dy) / len2;
      else t = len === 0 ? 1 : Math.hypot(x - g.x0, y - g.y0) / len;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      m.data[y * m.width + x] = clamp255(g.from + (g.to - g.from) * t);
    }
  }
  return r;
}
