import type { RgbaBitmap } from '../mask/types';
import type { DepthEstimator, DepthMap, ProgressCallback } from './types';

/**
 * Deterministic stand-in for tests and the `?mock-ml` dev mode: a radial falloff from the image
 * centre mixed with luminance, so bright central objects come out "near".
 */
export class FakeDepthEstimator implements DepthEstimator {
  private ready = false;

  async load(onProgress?: ProgressCallback): Promise<void> {
    onProgress?.({ kind: 'file', file: 'fake.onnx', loaded: 1, total: 1 });
    onProgress?.({ kind: 'status', status: 'ready' });
    this.ready = true;
  }

  async estimate(img: RgbaBitmap): Promise<DepthMap> {
    if (!this.ready) await this.load();
    const { width: w, height: h } = img;
    const data = new Float32Array(w * h);
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    const rmax = Math.hypot(cx, cy) || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const o = i * 4;
        const lum = (0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]) / 255;
        const radial = 1 - Math.hypot(x - cx, y - cy) / rmax;
        data[i] = 0.6 * radial + 0.4 * lum;
      }
    }
    return { width: w, height: h, data };
  }

  dispose(): void {
    this.ready = false;
  }
}
