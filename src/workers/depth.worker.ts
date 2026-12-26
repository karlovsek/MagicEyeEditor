import { expose } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import type { DepthEstimator, DepthMap, Device, Progress, Segmenter, SegPoint } from '@/core/depth/types';
import { FakeDepthEstimator } from '@/core/depth/fake';
import { FakeSegmenter } from '@/core/depth/fakeSam';
import { createTrace } from './trace';

export interface DepthApi {
  configure(o: { baseUrl: string; mock: boolean }): void;
  /** Loads (or reuses) a depth model. Prefers WebGPU and falls back to WASM. */
  loadDepth(repo: string, dtype: string, onProgress?: (p: Progress) => void): Promise<{ device: Device }>;
  estimateDepth(img: RgbaBitmap, cacheKey: string): Promise<DepthMap>;
  loadSam(repo: string, dtype: string, onProgress?: (p: Progress) => void): Promise<{ device: Device }>;
  /** Computes and caches the image embedding; cheap to call again with the same key. */
  setSamImage(img: RgbaBitmap, key: string): Promise<void>;
  segment(points: SegPoint[]): Promise<{ mask: MaskBitmap; score: number }>;
}

let baseUrl = './models/';
let mock = false;

const trace = createTrace('depth.worker');

let webgpuProbe: Promise<boolean> | null = null;

/** WebGPU availability, probed once. The adapter request can stall in background tabs, so it is time-boxed. */
function detectWebGPU(): Promise<boolean> {
  if (!webgpuProbe) {
    webgpuProbe = (async () => {
      try {
        const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
        if (!gpu) return false;
        const timeout = new Promise<null>((r) => setTimeout(() => r(null), 3000));
        return (await Promise.race([gpu.requestAdapter(), timeout])) !== null;
      } catch {
        return false;
      }
    })();
  }
  return webgpuProbe;
}

async function resolveDevice(): Promise<Device> {
  return !mock && (await detectWebGPU()) ? 'webgpu' : 'wasm';
}

/** Generic holder for a lazily (re)created model with WebGPU → WASM fallback. */
class Slot<T extends { dispose(): void }> {
  instance: T | null = null;
  key = '';
  device: Device = 'wasm';

  constructor(
    private readonly create: (repo: string, dtype: string, device: Device, onProgress?: (p: Progress) => void) => Promise<T>,
    /** Called when the loaded instance goes away; drop anything derived from it here. */
    private readonly onDispose: () => void,
  ) {}

  async load(repo: string, dtype: string, onProgress?: (p: Progress) => void): Promise<{ device: Device }> {
    trace('slot.load', repo, dtype, 'mock=', mock);
    let target = await resolveDevice();
    trace('slot.load device', target);
    const key = `${repo}|${dtype}|${target}|${mock}`;
    if (this.instance && this.key === key) return { device: this.device };
    this.dispose();
    onProgress?.({ kind: 'status', status: 'loading' });
    try {
      this.instance = await this.create(repo, dtype, target, onProgress);
      trace('slot.load created');
    } catch (e) {
      trace('slot.load create failed', e);
      if (target !== 'webgpu') throw e;
      onProgress?.({ kind: 'status', status: 'loading', message: 'WebGPU failed, falling back to WASM' });
      target = 'wasm';
      this.instance = await this.create(repo, dtype, target, onProgress);
    }
    this.key = key;
    this.device = target;
    onProgress?.({ kind: 'status', status: 'ready' });
    trace('slot.load done');
    return { device: target };
  }

  private dispose(): void {
    this.instance?.dispose();
    this.instance = null;
    this.key = '';
    this.onDispose();
  }
}

const depthCache = new Map<string, DepthMap>();
const CACHE_LIMIT = 6;
/** Which image the loaded segmenter currently holds embeddings for. */
let samImageKey = '';

const depth = new Slot<DepthEstimator>(async (repo, dtype, device, onProgress) => {
  if (mock) {
    const fake = new FakeDepthEstimator();
    await fake.load(onProgress);
    return fake;
  }
  const { configureTransformers, TransformersDepthEstimator } = await import('@/core/depth/transformersDepth');
  configureTransformers(baseUrl);
  const est = new TransformersDepthEstimator(repo, dtype, device);
  await est.load(onProgress);
  return est;
}, () => depthCache.clear());

const sam = new Slot<Segmenter>(async (repo, dtype, device, onProgress) => {
  if (mock) {
    const fake = new FakeSegmenter();
    await fake.load(onProgress);
    return fake;
  }
  const { configureTransformers } = await import('@/core/depth/transformersDepth');
  const { TransformersSegmenter } = await import('@/core/depth/transformersSam');
  configureTransformers(baseUrl);
  const seg = new TransformersSegmenter(repo, dtype, device);
  await seg.load(onProgress);
  return seg;
}, () => {
  samImageKey = '';
});

const api: DepthApi = {
  configure(o) {
    baseUrl = o.baseUrl.endsWith('/') ? o.baseUrl : `${o.baseUrl}/`;
    mock = o.mock;
  },

  loadDepth: (repo, dtype, onProgress) => depth.load(repo, dtype, onProgress),

  async estimateDepth(img, cacheKey) {
    if (!depth.instance) throw new Error('No depth model loaded');
    const key = `${depth.key}|${cacheKey}`;
    const hit = depthCache.get(key);
    if (hit) return hit;
    const result = await depth.instance.estimate(img);
    depthCache.set(key, result);
    if (depthCache.size > CACHE_LIMIT) depthCache.delete(depthCache.keys().next().value as string);
    return result;
  },

  loadSam: (repo, dtype, onProgress) => sam.load(repo, dtype, onProgress),

  async setSamImage(img, key) {
    if (!sam.instance) throw new Error('No segmentation model loaded');
    const imageKey = `${sam.key}|${key}`;
    if (samImageKey === imageKey) return;
    samImageKey = ''; // stays invalid if the embedding fails part-way
    await sam.instance.setImage(img);
    samImageKey = imageKey;
  },

  async segment(points) {
    if (!sam.instance) throw new Error('No segmentation model loaded');
    return sam.instance.segment(points);
  },
};

expose(api);
