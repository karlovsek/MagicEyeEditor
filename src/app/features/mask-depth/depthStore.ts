import { create } from 'zustand';
import { proxy } from 'comlink';
import type { RgbaBitmap } from '@/core/mask/types';
import type { Point, Rect } from '@/core/mask/draw';
import type { DepthMap, Device, ModelsManifest, Progress } from '@/core/depth';
import { depthWorker, isMockMl, modelsBaseUrl } from '@/app/lib/workers';

export type BackgroundMode = 'none' | 'lasso' | 'threshold';
export type RoiTool = 'crop' | 'lasso' | 'none';

export interface DepthState {
  image: RgbaBitmap | null;
  imageName: string | null;
  /** Content hash of the image, used as cache key. */
  imageKey: string;
  crop: Rect | null;
  lasso: Point[];
  roiTool: RoiTool;
  /** Depth of the cropped region (image coordinates after crop). */
  depth: DepthMap | null;
  near: number;
  far: number;
  invert: boolean;
  bgMode: BackgroundMode;
  bgThreshold: number;
  status: 'idle' | 'loading-model' | 'estimating' | 'ready' | 'error';
  progress: { file: string; loaded: number; total: number } | null;
  statusMessage: string | null;
  device: Device | null;
  error: string | null;
  manifest: ModelsManifest | null | 'missing' | 'unknown';
  loadedModel: string | null;
  set(patch: Partial<Omit<DepthState, 'set' | 'checkModels' | 'estimate'>>): void;
  checkModels(): Promise<void>;
  estimate(repo: string, dtype: string, region: RgbaBitmap, regionKey: string): Promise<void>;
}

export const useDepthStore = create<DepthState>()((set, get) => ({
  image: null,
  imageName: null,
  imageKey: '',
  crop: null,
  lasso: [],
  roiTool: 'none',
  depth: null,
  near: 1,
  far: 0,
  invert: false,
  bgMode: 'none',
  bgThreshold: 0.15,
  status: 'idle',
  progress: null,
  statusMessage: null,
  device: null,
  error: null,
  manifest: 'unknown',
  loadedModel: null,
  set: (patch) => set(patch),

  async checkModels() {
    if (isMockMl()) {
      set({ manifest: { fetchedAt: 'mock', ort: true, models: [] } });
      return;
    }
    try {
      const res = await fetch(`${modelsBaseUrl()}manifest.json`, { cache: 'no-cache' });
      if (!res.ok) {
        set({ manifest: 'missing' });
        return;
      }
      set({ manifest: (await res.json()) as ModelsManifest });
    } catch {
      set({ manifest: 'missing' });
    }
  },

  async estimate(repo, dtype, region, regionKey) {
    const worker = depthWorker();
    set({ status: 'loading-model', error: null, progress: null, statusMessage: null });
    try {
      const { device } = await worker.loadDepth(
        repo,
        dtype,
        'auto',
        proxy((p: Progress) => {
          if (p.kind === 'file') set({ progress: { file: p.file, loaded: p.loaded, total: p.total } });
          else set({ statusMessage: p.message ?? null });
        }),
      );
      set({ device, loadedModel: `${repo} (${dtype}, ${device})`, status: 'estimating', progress: null });
      const depth = await worker.estimateDepth(region, regionKey);
      if (get().imageKey + JSON.stringify(get().crop) !== regionKey) return; // image changed meanwhile
      set({ depth, status: 'ready' });
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },
}));

if (import.meta.env.DEV) Object.assign(window, { __depth: useDepthStore });
