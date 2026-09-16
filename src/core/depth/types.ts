import type { MaskBitmap, RgbaBitmap } from '../mask/types';

/** Relative depth as produced by monocular estimators: larger values are nearer. Not normalised. */
export interface DepthMap {
  width: number;
  height: number;
  data: Float32Array;
}

export type Progress =
  | { kind: 'file'; file: string; loaded: number; total: number }
  | { kind: 'status'; status: 'loading' | 'ready' | 'error'; message?: string };

export type ProgressCallback = (p: Progress) => void;

export interface DepthEstimator {
  load(onProgress?: ProgressCallback): Promise<void>;
  estimate(img: RgbaBitmap): Promise<DepthMap>;
  dispose(): void;
}

export interface SegPoint {
  x: number;
  y: number;
  /** 1 = include, 0 = exclude. */
  label: 0 | 1;
}

export interface Segmenter {
  load(onProgress?: ProgressCallback): Promise<void>;
  setImage(img: RgbaBitmap): Promise<void>;
  segment(points: SegPoint[]): Promise<{ mask: MaskBitmap; score: number }>;
  dispose(): void;
}

export type Device = 'webgpu' | 'wasm';
