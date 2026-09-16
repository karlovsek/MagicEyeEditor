import { expose } from 'comlink';
import type { RgbaBitmap } from '@/core/mask/types';
import type { DepthEstimator, DepthMap, Device, Progress } from '@/core/depth/types';
import { FakeDepthEstimator } from '@/core/depth/fake';

export interface DepthApi {
  configure(o: { baseUrl: string; mock: boolean }): void;
  hasWebGPU(): Promise<boolean>;
  /** Loads (or reuses) a depth model. `device: 'auto'` prefers WebGPU and falls back to WASM. */
  loadDepth(repo: string, dtype: string, device: Device | 'auto', onProgress?: (p: Progress) => void): Promise<{ device: Device }>;
  estimateDepth(img: RgbaBitmap, cacheKey: string): Promise<DepthMap>;
  disposeDepth(): void;
}

let baseUrl = './models/';
let mock = false;
let estimator: DepthEstimator | null = null;
let estimatorKey = '';
let estimatorDevice: Device = 'wasm';
const cache = new Map<string, DepthMap>();
const CACHE_LIMIT = 6;

async function detectWebGPU(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu) return false;
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

async function createEstimator(repo: string, dtype: string, device: Device, onProgress?: (p: Progress) => void): Promise<DepthEstimator> {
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
}

const api: DepthApi = {
  configure(o) {
    baseUrl = o.baseUrl.endsWith('/') ? o.baseUrl : `${o.baseUrl}/`;
    mock = o.mock;
  },

  hasWebGPU: detectWebGPU,

  async loadDepth(repo, dtype, device, onProgress) {
    let target: Device = device === 'auto' ? ((await detectWebGPU()) ? 'webgpu' : 'wasm') : device;
    const key = `${repo}|${dtype}|${target}|${mock}`;
    if (estimator && estimatorKey === key) return { device: estimatorDevice };
    estimator?.dispose();
    estimator = null;
    onProgress?.({ kind: 'status', status: 'loading' });
    try {
      estimator = await createEstimator(repo, dtype, target, onProgress);
    } catch (e) {
      if (target === 'webgpu') {
        // WebGPU can be present but unusable for this model; try the portable backend once.
        onProgress?.({ kind: 'status', status: 'loading', message: 'WebGPU failed, falling back to WASM' });
        target = 'wasm';
        estimator = await createEstimator(repo, dtype, target, onProgress);
      } else {
        throw e;
      }
    }
    estimatorKey = key;
    estimatorDevice = target;
    cache.clear();
    onProgress?.({ kind: 'status', status: 'ready' });
    return { device: target };
  },

  async estimateDepth(img, cacheKey) {
    if (!estimator) throw new Error('No depth model loaded');
    const key = `${estimatorKey}|${cacheKey}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const depth = await estimator.estimate(img);
    cache.set(key, depth);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
    return depth;
  },

  disposeDepth() {
    estimator?.dispose();
    estimator = null;
    estimatorKey = '';
    cache.clear();
  },
};

expose(api);
