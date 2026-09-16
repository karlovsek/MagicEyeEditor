import { AutoProcessor, env, pipeline, RawImage } from '@huggingface/transformers';
import type { RgbaBitmap } from '../mask/types';
import { resizeDepth } from './postprocess';
import type { DepthEstimator, DepthMap, Device, ProgressCallback } from './types';

/* The transformers.js typings are loose around options and outputs; keep the casts in one place. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/**
 * Points transformers.js at the locally served model directory and ONNX runtime files.
 * `baseUrl` must end with a slash (e.g. `https://host/app/models/`).
 */
export function configureTransformers(baseUrl: string): void {
  const e = env as Loose;
  e.allowRemoteModels = false;
  e.allowLocalModels = true;
  e.localModelPath = baseUrl;
  if (e.backends?.onnx?.wasm) e.backends.onnx.wasm.wasmPaths = `${baseUrl}ort/`;
}

export function forwardProgress(onProgress?: ProgressCallback): (p: Loose) => void {
  return (p) => {
    if (!onProgress || !p) return;
    if (p.status === 'progress' && typeof p.loaded === 'number') {
      onProgress({ kind: 'file', file: String(p.file ?? ''), loaded: p.loaded, total: p.total ?? 0 });
    } else if (p.status === 'ready') {
      onProgress({ kind: 'status', status: 'ready' });
    } else if (p.status === 'initiate' || p.status === 'download') {
      onProgress({ kind: 'status', status: 'loading', message: String(p.file ?? '') });
    }
  };
}

export class TransformersDepthEstimator implements DepthEstimator {
  private pipe: Loose = null;

  constructor(
    readonly repo: string,
    readonly dtype: string,
    readonly device: Device,
  ) {}

  async load(onProgress?: ProgressCallback): Promise<void> {
    const progress_callback = forwardProgress(onProgress);
    this.pipe = await (pipeline as Loose)('depth-estimation', this.repo, {
      dtype: this.dtype,
      device: this.device,
      progress_callback,
    });
    // With locally served models the pipeline factory cannot list the repo's files and may skip the
    // image processor; load it explicitly so `pipe(image)` has something to preprocess with.
    if (typeof this.pipe.processor !== 'function') {
      this.pipe.processor = await (AutoProcessor as Loose).from_pretrained(this.repo, { progress_callback });
    }
  }

  async estimate(img: RgbaBitmap): Promise<DepthMap> {
    if (!this.pipe) await this.load();
    const raw = new RawImage(new Uint8ClampedArray(img.data), img.width, img.height, 4);
    const out = await this.pipe(raw);
    const tensor = out.predicted_depth;
    const dims: number[] = tensor.dims;
    const h = dims[dims.length - 2];
    const w = dims[dims.length - 1];
    const data = Float32Array.from(tensor.data as ArrayLike<number>);
    return resizeDepth({ width: w, height: h, data: data.subarray(0, w * h) }, img.width, img.height);
  }

  dispose(): void {
    try {
      this.pipe?.dispose?.();
    } catch {
      // ignore
    }
    this.pipe = null;
  }
}
