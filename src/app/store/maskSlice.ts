import type { MaskBitmap } from '@/core/mask/types';
import { proceduralMask } from '@/core/mask/procedural';
import type { SliceCreator } from './types';

export type MaskSource = 'sample' | 'text' | 'draw' | 'obj' | 'depth' | 'library' | 'import';

export interface MaskSlice {
  mask: MaskBitmap;
  maskName: string;
  maskSource: MaskSource;
  maskSourceParams: Record<string, unknown> | null;
  /** Library id when the current mask was loaded from / saved to the library. */
  maskId: string | null;
  setMask(mask: MaskBitmap, meta?: { name?: string; source?: MaskSource; params?: Record<string, unknown> | null; id?: string | null }): void;
}

export const createMaskSlice: SliceCreator<MaskSlice> = (set, get) => ({
  mask: proceduralMask('sphere', 800, 600),
  maskName: 'Sphere',
  maskSource: 'sample',
  maskSourceParams: { kind: 'sphere' },
  maskId: null,
  setMask(mask, meta) {
    set({
      mask,
      maskName: meta?.name ?? get().maskName,
      maskSource: meta?.source ?? get().maskSource,
      maskSourceParams: meta?.params === undefined ? get().maskSourceParams : meta.params,
      maskId: meta?.id === undefined ? null : meta.id,
    });
    get().requestPreview();
  },
});
