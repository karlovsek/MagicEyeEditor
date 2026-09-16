import { AutoProcessor, RawImage, SamModel, Tensor } from '@huggingface/transformers';
import { createMask } from '../mask/create';
import type { MaskBitmap, RgbaBitmap } from '../mask/types';
import { forwardProgress } from './transformersDepth';
import type { Device, ProgressCallback, SegPoint, Segmenter } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/** SAM-family point-prompt segmentation with cached image embeddings. */
export class TransformersSegmenter implements Segmenter {
  private model: Loose = null;
  private processor: Loose = null;
  private inputs: Loose = null;
  private embeddings: Loose = null;

  constructor(
    readonly repo: string,
    readonly dtype: string,
    readonly device: Device,
  ) {}

  async load(onProgress?: ProgressCallback): Promise<void> {
    const progress_callback = forwardProgress(onProgress);
    this.model = await (SamModel as Loose).from_pretrained(this.repo, { dtype: this.dtype, device: this.device, progress_callback });
    this.processor = await (AutoProcessor as Loose).from_pretrained(this.repo, { progress_callback });
  }

  async setImage(img: RgbaBitmap): Promise<void> {
    if (!this.model) await this.load();
    const raw = new RawImage(new Uint8ClampedArray(img.data), img.width, img.height, 4);
    this.inputs = await this.processor(raw);
    this.embeddings = await this.model.get_image_embeddings(this.inputs);
  }

  async segment(points: SegPoint[]): Promise<{ mask: MaskBitmap; score: number }> {
    if (!this.inputs || !this.embeddings) throw new Error('setImage must be called before segment');
    if (points.length === 0) throw new Error('At least one point is required');
    const coords = points.map((p) => [p.x, p.y]);
    const input_points = this.processor.reshape_input_points([[coords]], this.inputs.original_sizes, this.inputs.reshaped_input_sizes);
    const input_labels = new Tensor('int64', BigInt64Array.from(points.map((p) => BigInt(p.label))), [1, 1, points.length]);
    const outputs = await this.model({ ...this.embeddings, input_points, input_labels });
    const masks = await this.processor.post_process_masks(outputs.pred_masks, this.inputs.original_sizes, this.inputs.reshaped_input_sizes);
    const tensor: Loose = masks[0];
    const dims: number[] = tensor.dims;
    const h = dims[dims.length - 2];
    const w = dims[dims.length - 1];
    const plane = h * w;
    const scores: ArrayLike<number> = outputs.iou_scores.data;
    let best = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
    const numMasks = Math.max(1, Math.floor(tensor.data.length / plane));
    const offset = Math.min(best, numMasks - 1) * plane;
    const mask = createMask(w, h);
    const data: ArrayLike<number> = tensor.data;
    for (let i = 0; i < plane; i++) mask.data[i] = data[offset + i] ? 255 : 0;
    return { mask, score: Number(scores[best] ?? 0) };
  }

  dispose(): void {
    try {
      this.model?.dispose?.();
    } catch {
      // ignore
    }
    this.model = this.processor = this.inputs = this.embeddings = null;
  }
}
