import type { MaskBitmap } from '@/core/mask/types';
import { proceduralMask } from '@/core/mask/procedural';
import { compose, type ComposeMode } from '@/core/mask/compose';
import { blurMask, feather, flipMask, invertMask, isIdentityLevels, levels, threshold, IDENTITY_LEVELS, type LevelsOptions } from '@/core/mask/ops';
import { newId } from '@/core/db/ids';
import type { SliceCreator } from './types';

export type MaskSource = 'sample' | 'text' | 'draw' | 'obj' | 'depth' | 'library' | 'import';

export interface MaskLayer {
  id: string;
  name: string;
  mask: MaskBitmap;
  mode: ComposeMode;
  dx: number;
  dy: number;
  opacity: number;
  visible: boolean;
}

export interface Finishing {
  levels: LevelsOptions;
  blur: number;
  feather: number;
  invert: boolean;
  thresholdOn: boolean;
  threshold: number;
  flipX: boolean;
  flipY: boolean;
}

export const DEFAULT_FINISHING: Finishing = {
  levels: IDENTITY_LEVELS,
  blur: 0,
  feather: 0,
  invert: false,
  thresholdOn: false,
  threshold: 128,
  flipX: false,
  flipY: false,
};

export function isDefaultFinishing(f: Finishing): boolean {
  return (
    isIdentityLevels(f.levels) && f.blur === 0 && f.feather === 0 && !f.invert && !f.thresholdOn && !f.flipX && !f.flipY
  );
}

/** Flatten layers onto the base, then run the finishing pipeline. Pure. */
export function computeEffectiveMask(base: MaskBitmap, layers: MaskLayer[], f: Finishing): MaskBitmap {
  let m = base;
  for (const l of layers) {
    if (!l.visible) continue;
    m = compose(m, l.mask, { mode: l.mode, dx: l.dx, dy: l.dy, opacity: l.opacity });
  }
  if (isDefaultFinishing(f)) return m;
  if (!isIdentityLevels(f.levels)) m = levels(m, f.levels);
  if (f.blur > 0) m = blurMask(m, f.blur);
  if (f.feather > 0) m = feather(m, f.feather);
  if (f.thresholdOn) m = threshold(m, f.threshold);
  if (f.invert) m = invertMask(m);
  if (f.flipX) m = flipMask(m, 'x');
  if (f.flipY) m = flipMask(m, 'y');
  return m;
}

export interface MaskSlice {
  /** Base mask being authored (what the Draw tool edits). */
  mask: MaskBitmap;
  maskName: string;
  maskSource: MaskSource;
  maskSourceParams: Record<string, unknown> | null;
  /** Library id when the current mask was loaded from / saved to the library. */
  maskId: string | null;
  layers: MaskLayer[];
  finishing: Finishing;
  /** Base + layers + finishing; what gets rendered and exported. */
  effectiveMask: MaskBitmap;
  setMask(mask: MaskBitmap, meta?: { name?: string; source?: MaskSource; params?: Record<string, unknown> | null; id?: string | null }): void;
  addLayer(mask: MaskBitmap, name: string): void;
  updateLayer(id: string, patch: Partial<Omit<MaskLayer, 'id' | 'mask'>>): void;
  removeLayer(id: string): void;
  moveLayer(id: string, direction: -1 | 1): void;
  setFinishing(patch: Partial<Finishing>): void;
  resetFinishing(): void;
  /** Applies layers and finishing into the base mask and resets both. */
  bakeFinishing(): void;
  recomputeEffective(): void;
}

const initialMask = proceduralMask('sphere', 800, 600);

export const createMaskSlice: SliceCreator<MaskSlice> = (set, get) => ({
  mask: initialMask,
  maskName: 'Sphere',
  maskSource: 'sample',
  maskSourceParams: { kind: 'sphere' },
  maskId: null,
  layers: [],
  finishing: DEFAULT_FINISHING,
  effectiveMask: initialMask,

  recomputeEffective() {
    const { mask, layers, finishing } = get();
    set({ effectiveMask: computeEffectiveMask(mask, layers, finishing) });
    get().requestPreview();
  },

  setMask(mask, meta) {
    set({
      mask,
      maskName: meta?.name ?? get().maskName,
      maskSource: meta?.source ?? get().maskSource,
      maskSourceParams: meta?.params === undefined ? get().maskSourceParams : meta.params,
      maskId: meta?.id === undefined ? null : meta.id,
    });
    get().recomputeEffective();
  },

  addLayer(mask, name) {
    const base = get().mask;
    const layer: MaskLayer = {
      id: newId('msk'),
      name,
      mask,
      mode: 'max',
      dx: Math.round((base.width - mask.width) / 2),
      dy: Math.round((base.height - mask.height) / 2),
      opacity: 1,
      visible: true,
    };
    set({ layers: [...get().layers, layer] });
    get().recomputeEffective();
  },

  updateLayer(id, patch) {
    set({ layers: get().layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
    get().recomputeEffective();
  },

  removeLayer(id) {
    set({ layers: get().layers.filter((l) => l.id !== id) });
    get().recomputeEffective();
  },

  moveLayer(id, direction) {
    const layers = [...get().layers];
    const i = layers.findIndex((l) => l.id === id);
    const j = i + direction;
    if (i === -1 || j < 0 || j >= layers.length) return;
    [layers[i], layers[j]] = [layers[j], layers[i]];
    set({ layers });
    get().recomputeEffective();
  },

  setFinishing(patch) {
    set({ finishing: { ...get().finishing, ...patch } });
    get().recomputeEffective();
  },

  resetFinishing() {
    set({ finishing: DEFAULT_FINISHING });
    get().recomputeEffective();
  },

  bakeFinishing() {
    const { effectiveMask, maskName } = get();
    set({ mask: effectiveMask, layers: [], finishing: DEFAULT_FINISHING, maskId: null, maskName });
    get().recomputeEffective();
  },
});
