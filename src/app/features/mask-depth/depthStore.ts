import { create } from 'zustand';
import { proxy } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import type { Point, Rect } from '@/core/mask/draw';
import type { DepthMap, Device, ModelsManifest, Progress, SegPoint } from '@/core/depth';
import { depthWorker, isMockMl, modelsBaseUrl } from '@/app/lib/workers';

export type BackgroundMode = 'none' | 'lasso' | 'threshold' | 'segment';
export type RoiTool = 'crop' | 'lasso' | 'segment' | 'none';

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
  /** Segmentation prompts in full-image coordinates. */
  samPoints: SegPoint[];
  /** Segmentation result in cropped-region coordinates, 0/255. */
  samMask: MaskBitmap | null;
  samStatus: 'idle' | 'loading-model' | 'segmenting' | 'ready' | 'error';
  samError: string | null;
  samProgress: { file: string; loaded: number; total: number } | null;
  set(patch: Partial<Omit<DepthState, 'set' | 'checkModels' | 'estimate' | 'segment'>>): void;
  checkModels(): Promise<void>;
  estimate(repo: string, dtype: string, region: RgbaBitmap, regionKey: string): Promise<void>;
  segment(repo: string, dtype: string, region: RgbaBitmap, regionKey: string, points: SegPoint[]): Promise<void>;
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
  samPoints: [],
  samMask: null,
  samStatus: 'idle',
  samError: null,
  samProgress: null,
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

  async segment(repo, dtype, region, regionKey, points) {
    if (import.meta.env.DEV) console.debug('[depth] segment', points.length, 'points');
    if (points.length === 0) {
      set({ samMask: null, samStatus: 'idle' });
      return;
    }
    const worker = depthWorker();
    set({ samStatus: 'loading-model', samError: null });
    try {
      await worker.loadSam(
        repo,
        dtype,
        'auto',
        proxy((p: Progress) => {
          if (p.kind === 'file') set({ samProgress: { file: p.file, loaded: p.loaded, total: p.total } });
        }),
      );
      set({ samStatus: 'segmenting', samProgress: null });
      await worker.setSamImage(region, regionKey);
      const ox = get().crop?.x ?? 0;
      const oy = get().crop?.y ?? 0;
      const local = points.map((p) => ({ x: p.x - ox, y: p.y - oy, label: p.label }));
      const { mask } = await worker.segment(local);
      if (get().samPoints !== points) return; // superseded
      set({ samMask: mask, samStatus: 'ready' });
    } catch (e) {
      set({ samStatus: 'error', samError: e instanceof Error ? e.message : String(e) });
    }
  },
}));

if (import.meta.env.DEV) Object.assign(window, { __depth: useDepthStore });
