import { create } from 'zustand';
import { MaskHistory } from '@/core/mask/history';

export type DrawTool = 'brush' | 'eraser' | 'blur' | 'fill' | 'picker' | 'rect' | 'ellipse' | 'polygon' | 'gradient' | 'pan';

export interface DrawSettings {
  tool: DrawTool;
  size: number;
  hardness: number;
  opacity: number;
  pressureSize: boolean;
  /** Primary gray value painted by brush/shapes and the gradient start. */
  value: number;
  /** Secondary gray value (gradient end; swap with X). */
  secondary: number;
  tolerance: number;
  gradientType: 'linear' | 'radial';
  /** Bumped after every history change so buttons re-render. */
  historyVersion: number;
}

interface DrawStore extends DrawSettings {
  set(patch: Partial<DrawSettings>): void;
  swapValues(): void;
  bumpHistory(): void;
}

export const useDrawStore = create<DrawStore>()((set) => ({
  tool: 'brush',
  size: 60,
  hardness: 0.7,
  opacity: 1,
  pressureSize: true,
  value: 255,
  secondary: 0,
  tolerance: 24,
  gradientType: 'linear',
  historyVersion: 0,
  set: (patch) => set(patch),
  swapValues: () => set((s) => ({ value: s.secondary, secondary: s.value })),
  bumpHistory: () => set((s) => ({ historyVersion: s.historyVersion + 1 })),
}));

/** One undo history for the whole drawing session. */
export const drawHistory = new MaskHistory(60);

export const TOOL_SHORTCUTS: Record<string, DrawTool> = {
  b: 'brush',
  e: 'eraser',
  u: 'blur',
  f: 'fill',
  i: 'picker',
  r: 'rect',
  o: 'ellipse',
  p: 'polygon',
  g: 'gradient',
  h: 'pan',
};
