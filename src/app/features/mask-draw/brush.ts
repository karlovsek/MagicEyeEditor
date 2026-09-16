import { getStroke } from 'perfect-freehand';
import type { MaskBitmap } from '@/core/mask/types';
import { clipRect, unionRect, type Rect } from '@/core/mask/draw';
import { blurMask } from '@/core/mask/ops';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

export interface StrokeSettings {
  size: number;
  hardness: number;
  opacity: number;
  pressureSize: boolean;
  /** Gray value to paint; ignored for `blur` strokes. */
  value: number;
  mode: 'paint' | 'blur';
}

/**
 * Renders one brush stroke incrementally. The whole stroke is re-rasterised on every update from
 * the base pixels captured at stroke start, so overlapping segments never double-paint.
 */
export class StrokeRenderer {
  private readonly base: Uint8ClampedArray;
  private readonly blurred: Uint8ClampedArray | null;
  private readonly canvas: OffscreenCanvas;
  private readonly ctx: OffscreenCanvasRenderingContext2D;
  private dirty: Rect | null = null;

  constructor(
    private readonly mask: MaskBitmap,
    private readonly s: StrokeSettings,
  ) {
    this.base = new Uint8ClampedArray(mask.data);
    this.blurred = s.mode === 'blur' ? blurMask(mask, Math.max(1, s.size / 6)).data : null;
    this.canvas = new OffscreenCanvas(mask.width, mask.height);
    this.ctx = this.canvas.getContext('2d')!;
  }

  private blurPx(): number {
    return this.s.hardness >= 1 ? 0 : this.s.size * (1 - this.s.hardness) * 0.35;
  }

  /** Re-renders the stroke for `points` and returns the union dirty rect so far. */
  update(points: StrokePoint[]): Rect | null {
    if (points.length === 0) return this.dirty;
    const outline = getStroke(
      points.map((p) => [p.x, p.y, p.pressure]),
      {
        size: this.s.size,
        thinning: this.s.pressureSize ? 0.5 : 0,
        smoothing: 0.5,
        streamline: 0.35,
        simulatePressure: false,
        last: false,
      },
    );
    if (outline.length === 0) return this.dirty;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of outline) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const pad = Math.ceil(this.blurPx() * 3 + 2);
    const box = clipRect(
      { x: Math.floor(minX) - pad, y: Math.floor(minY) - pad, w: Math.ceil(maxX - minX) + 2 * pad, h: Math.ceil(maxY - minY) + 2 * pad },
      this.mask.width,
      this.mask.height,
    );
    this.dirty = unionRect(this.dirty, box);
    const r = this.dirty;
    if (!r) return null;

    const ctx = this.ctx;
    ctx.clearRect(r.x, r.y, r.w, r.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.filter = this.blurPx() > 0 ? `blur(${this.blurPx()}px)` : 'none';
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(outline[0][0], outline[0][1]);
    for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i][0], outline[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const img = ctx.getImageData(r.x, r.y, r.w, r.h).data;
    const w = this.mask.width;
    const target = this.s.value;
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        const i = (r.y + y) * w + (r.x + x);
        const a = (img[(y * r.w + x) * 4 + 3] / 255) * this.s.opacity;
        const b = this.base[i];
        const t = this.blurred ? this.blurred[i] : target;
        this.mask.data[i] = a <= 0 ? b : Math.round(b + (t - b) * a);
      }
    }
    return r;
  }
}
