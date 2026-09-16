import { createMask } from '../mask/create';
import type { MaskBitmap, RgbaBitmap } from '../mask/types';
import type { ProgressCallback, SegPoint, Segmenter } from './types';

/** Colour distance threshold for the flood fill (0..441). */
const TOLERANCE = 40;

function grow(img: RgbaBitmap, seed: SegPoint, out: Uint8Array, mark: number): void {
  const { width: w, height: h, data } = img;
  const sx = Math.floor(seed.x);
  const sy = Math.floor(seed.y);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
  const s = (sy * w + sx) * 4;
  const r0 = data[s], g0 = data[s + 1], b0 = data[s + 2];
  const visited = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  visited[sy * w + sx] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const o = i * 4;
    const dist = Math.hypot(data[o] - r0, data[o + 1] - g0, data[o + 2] - b0);
    if (dist > TOLERANCE) continue;
    out[i] = mark;
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0 && !visited[i - 1]) (visited[i - 1] = 1), stack.push(i - 1);
    if (x < w - 1 && !visited[i + 1]) (visited[i + 1] = 1), stack.push(i + 1);
    if (y > 0 && !visited[i - w]) (visited[i - w] = 1), stack.push(i - w);
    if (y < h - 1 && !visited[i + w]) (visited[i + w] = 1), stack.push(i + w);
  }
}

/** Stand-in segmenter: colour flood fill from positive points, minus fills from negative points. */
export class FakeSegmenter implements Segmenter {
  private image: RgbaBitmap | null = null;

  async load(onProgress?: ProgressCallback): Promise<void> {
    onProgress?.({ kind: 'status', status: 'ready' });
  }

  async setImage(img: RgbaBitmap): Promise<void> {
    this.image = img;
  }

  async segment(points: SegPoint[]): Promise<{ mask: MaskBitmap; score: number }> {
    if (!this.image) throw new Error('setImage must be called before segment');
    const { width: w, height: h } = this.image;
    const region = new Uint8Array(w * h);
    for (const p of points) if (p.label === 1) grow(this.image, p, region, 1);
    for (const p of points) if (p.label === 0) grow(this.image, p, region, 0);
    const mask = createMask(w, h);
    for (let i = 0; i < region.length; i++) mask.data[i] = region[i] ? 255 : 0;
    return { mask, score: 1 };
  }

  dispose(): void {
    this.image = null;
  }
}
