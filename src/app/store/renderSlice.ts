import type { RgbaBitmap } from '@/core/mask/types';
import { DEFAULT_PARAMS, type StereogramParams } from '@/core/stereogram';
import { stereogramWorker } from '@/app/lib/workers';
import type { SliceCreator } from './types';

/** Previews up to this many output pixels render at full resolution so 100 % zoom is exact. */
export const PREVIEW_MAX_PIXELS = 2_500_000;

export interface RenderSlice {
  params: StereogramParams;
  pattern: RgbaBitmap | null;
  patternId: string | null;
  patternName: string | null;
  preview: RgbaBitmap | null;
  /** Ratio preview / full size. */
  previewScale: number;
  rendering: boolean;
  lastRenderMs: number | null;
  setParams(patch: Partial<StereogramParams>): void;
  setPattern(img: RgbaBitmap | null, id: string | null, name?: string | null): void;
  requestPreview(): void;
  renderFull(): Promise<RgbaBitmap>;
}

let previewTimer: ReturnType<typeof setTimeout> | null = null;
let previewGeneration = 0;

/**
 * Renders at full size up to `PREVIEW_MAX_PIXELS`; above that, scales size and dpi together so
 * separations stay proportional in the preview.
 */
export function previewParams(p: StereogramParams): { params: StereogramParams; scale: number } {
  const scale = Math.min(1, Math.sqrt(PREVIEW_MAX_PIXELS / (p.width * p.height)));
  if (scale === 1) return { params: p, scale };
  return {
    scale,
    params: {
      ...p,
      width: Math.max(1, Math.round(p.width * scale)),
      height: Math.max(1, Math.round(p.height * scale)),
      dpi: p.dpi * scale,
    },
  };
}

export const createRenderSlice: SliceCreator<RenderSlice> = (set, get) => ({
  params: DEFAULT_PARAMS,
  pattern: null,
  patternId: null,
  patternName: null,
  preview: null,
  previewScale: 1,
  rendering: false,
  lastRenderMs: null,

  setParams(patch) {
    set((s) => ({ params: { ...s.params, ...patch } }));
    get().requestPreview();
  },

  setPattern(img, id, name = null) {
    set({ pattern: img, patternId: id, patternName: name });
    get().requestPreview();
  },

  requestPreview() {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      previewTimer = null;
      const gen = ++previewGeneration;
      const { effectiveMask, params, pattern } = get();
      const { params: pp, scale } = previewParams(params);
      set({ rendering: true });
      const t0 = performance.now();
      try {
        const img = await stereogramWorker().render(effectiveMask, pp, pattern);
        if (gen !== previewGeneration) return; // a newer request superseded this one
        set({ preview: img, previewScale: scale, lastRenderMs: Math.round(performance.now() - t0) });
      } finally {
        if (gen === previewGeneration) set({ rendering: false });
      }
    }, 120);
  },

  async renderFull() {
    const { effectiveMask, params, pattern } = get();
    return stereogramWorker().render(effectiveMask, params, pattern);
  },
});
