import { create } from 'zustand';
import { proxy } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import type { Point, Rect } from '@/core/mask/draw';
import { depthBackground, MODELS, type BackgroundMode, type DepthMap, type DepthToMaskOptions, type Device, type ModelsManifest, type Progress, type SegPoint } from '@/core/depth';
import { errorMessage } from '@/app/lib/errors';
import { depthWorker, isMockMl, modelsBaseUrl } from '@/app/lib/workers';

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
  manifest: ModelsManifest | 'missing' | 'unknown';
  loadedModel: string | null;
  /** Segmentation prompts in full-image coordinates. */
  samPoints: SegPoint[];
  /** Segmentation result in cropped-region coordinates, 0/255. */
  samMask: MaskBitmap | null;
  samStatus: 'idle' | 'loading-model' | 'segmenting' | 'ready' | 'error';
  samError: string | null;
  samProgress: { file: string; loaded: number; total: number } | null;
  set(patch: Partial<Omit<DepthState, 'set' | 'clearLasso' | 'clearSubject' | 'checkModels' | 'estimate' | 'segment'>>): void;
  /** Both also leave the background mode that depended on what was cleared. */
  clearLasso(): void;
  clearSubject(): void;
  checkModels(): Promise<void>;
  estimate(repo: string, dtype: string, region: RgbaBitmap, regionKey: string): Promise<void>;
  segment(repo: string, dtype: string, region: RgbaBitmap, regionKey: string, points: SegPoint[]): Promise<void>;
}

/** Identifies the image region being worked on; cache key and staleness check for model results. */
export function regionKeyOf(s: Pick<DepthState, 'imageKey' | 'crop'>): string {
  return s.imageKey + JSON.stringify(s.crop);
}

type MaskSettings = Pick<DepthState, 'near' | 'far' | 'invert' | 'bgMode' | 'bgThreshold' | 'lasso' | 'crop' | 'samMask'>;

/** How the current settings turn `depth` into a mask; shared by the live mask and the 16-bit export. */
export function depthMaskOptions(depth: DepthMap, s: MaskSettings): DepthToMaskOptions {
  return { near: s.near, far: s.far, invert: s.invert, background: depthBackground(depth, s) };
}

/** Pretends every registered model file was downloaded. */
const MOCK_MANIFEST: ModelsManifest = {
  fetchedAt: 'mock',
  ort: true,
  models: MODELS.map(({ id, repo, files }) => ({ id, repo, files: files.map((path) => ({ path, size: 0 })) })),
};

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
  clearLasso: () => set((s) => ({ lasso: [], bgMode: s.bgMode === 'lasso' ? 'none' : s.bgMode })),
  clearSubject: () => set((s) => ({ samPoints: [], samMask: null, bgMode: s.bgMode === 'segment' ? 'none' : s.bgMode })),

  async checkModels() {
    if (isMockMl()) {
      set({ manifest: MOCK_MANIFEST });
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
        proxy((p: Progress) => {
          if (p.kind === 'file') set({ progress: { file: p.file, loaded: p.loaded, total: p.total } });
          else set({ statusMessage: p.message ?? null });
        }),
      );
      set({ device, loadedModel: `${repo} (${dtype}, ${device})`, status: 'estimating', progress: null });
      const depth = await worker.estimateDepth(region, regionKey);
      if (regionKeyOf(get()) !== regionKey) return; // image changed meanwhile
      set({ depth, status: 'ready' });
    } catch (e) {
      set({ status: 'error', error: errorMessage(e) });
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
      set({ samStatus: 'error', samError: errorMessage(e) });
    }
  },
}));

if (import.meta.env.DEV) Object.assign(window, { __depth: useDepthStore });
