import { expose } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import type { DepthEstimator, DepthMap, Device, Progress, Segmenter, SegPoint } from '@/core/depth/types';
import { FakeDepthEstimator } from '@/core/depth/fake';
import { FakeSegmenter } from '@/core/depth/fakeSam';

export interface DepthApi {
  configure(o: { baseUrl: string; mock: boolean }): void;
  /** Diagnostics: current configuration and which models are loaded. */
  status(): { baseUrl: string; mock: boolean; depth: string; sam: string };
  hasWebGPU(): Promise<boolean>;
  /** Loads (or reuses) a depth model. `device: 'auto'` prefers WebGPU and falls back to WASM. */
  loadDepth(repo: string, dtype: string, device: Device | 'auto', onProgress?: (p: Progress) => void): Promise<{ device: Device }>;
  estimateDepth(img: RgbaBitmap, cacheKey: string): Promise<DepthMap>;
  disposeDepth(): void;
  loadSam(repo: string, dtype: string, device: Device | 'auto', onProgress?: (p: Progress) => void): Promise<{ device: Device }>;
  /** Computes and caches the image embedding; cheap to call again with the same key. */
  setSamImage(img: RgbaBitmap, key: string): Promise<void>;
  segment(points: SegPoint[]): Promise<{ mask: MaskBitmap; score: number }>;
  disposeSam(): void;
}

let baseUrl = './models/';
let mock = false;

const log = new BroadcastChannel('magiceye-worker-log');
function trace(...args: unknown[]): void {
  log.postMessage(['depth.worker', ...args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : a))]);
}
self.addEventListener('error', (e) => trace('error', e.message));
self.addEventListener('unhandledrejection', (e) => trace('unhandledrejection', String(e.reason)));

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

async function resolveDevice(device: Device | 'auto'): Promise<Device> {
  if (mock) return 'wasm';
  return device === 'auto' ? ((await detectWebGPU()) ? 'webgpu' : 'wasm') : device;
}

/** Generic holder for a lazily (re)created model with WebGPU → WASM fallback. */
class Slot<T extends { dispose(): void }> {
  instance: T | null = null;
  key = '';
  device: Device = 'wasm';

  constructor(private readonly create: (repo: string, dtype: string, device: Device, onProgress?: (p: Progress) => void) => Promise<T>) {}

  async load(repo: string, dtype: string, device: Device | 'auto', onProgress?: (p: Progress) => void): Promise<{ device: Device }> {
    trace('slot.load', repo, dtype, device, 'mock=', mock);
    let target = await resolveDevice(device);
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

  dispose(): void {
    this.instance?.dispose();
    this.instance = null;
    this.key = '';
  }
}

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
});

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
});

const depthCache = new Map<string, DepthMap>();
const CACHE_LIMIT = 6;
let samImageKey = '';

const api: DepthApi = {
  configure(o) {
    baseUrl = o.baseUrl.endsWith('/') ? o.baseUrl : `${o.baseUrl}/`;
    mock = o.mock;
  },

  status() {
    return { baseUrl, mock, depth: depth.key, sam: sam.key };
  },

  hasWebGPU: detectWebGPU,

  async loadDepth(repo, dtype, device, onProgress) {
    const r = await depth.load(repo, dtype, device, onProgress);
    depthCache.clear();
    return r;
  },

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

  disposeDepth() {
    depth.dispose();
    depthCache.clear();
  },

  async loadSam(repo, dtype, device, onProgress) {
    const r = await sam.load(repo, dtype, device, onProgress);
    samImageKey = '';
    return r;
  },

  async setSamImage(img, key) {
    if (!sam.instance) throw new Error('No segmentation model loaded');
    if (samImageKey === `${sam.key}|${key}`) return;
    await sam.instance.setImage(img);
    samImageKey = `${sam.key}|${key}`;
  },

  async segment(points) {
    if (!sam.instance) throw new Error('No segmentation model loaded');
    return sam.instance.segment(points);
  },

  disposeSam() {
    sam.dispose();
    samImageKey = '';
  },
};

expose(api);
