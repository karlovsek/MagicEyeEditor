import type { FitMode } from '../mask/resize';

export type RenderMode = 'random-dot' | 'pattern';
export type Viewing = 'parallel' | 'cross-eyed';

export interface RandomDotParams {
  /** Probability of a foreground dot, 0..1. */
  density: number;
  seed: number;
  /** When true, dots are picked from `palette` instead of `foreground`. */
  colored: boolean;
  foreground: string;
  background: string;
  palette: string[];
}

export interface PatternParams {
  /** Tile width multiplier relative to the far-plane separation s(0). */
  tileScale: number;
}

export interface StereogramParams {
  width: number;
  height: number;
  dpi: number;
  eyeSepInches: number;
  /** Depth of field parameter μ (paper default 1/3). */
  mu: number;
  mode: RenderMode;
  viewing: Viewing;
  invertDepth: boolean;
  /** Mask value 0 maps to z = depthMin, 255 maps to z = depthMax. */
  depthMin: number;
  depthMax: number;
  fit: FitMode;
  randomDot: RandomDotParams;
  pattern: PatternParams;
  helperDots: boolean;
}

/**
 * Defaults tuned to be easy to fuse at 100 % zoom on a 32" 4K monitor at 150 % scaling (2560 × 1440
 * CSS px, ≈93 per inch): 1440 × 1080 fits a maximised window, and 92 dpi gives a background repeat
 * of 115 px (≈3.2 cm). An even eye separation in px (92 × 2.5 = 230) keeps the far plane off a
 * rounding edge, so faint noise in a mask's black areas does not show. `depthMax: 0.7` keeps the
 * near disparity at 15 px, 13 % of the repeat. A colourful pattern texture is the default; random dots stay
 * available.
 */
export const DEFAULT_PARAMS: StereogramParams = {
  width: 1440,
  height: 1080,
  dpi: 92,
  eyeSepInches: 2.5,
  mu: 1 / 3,
  mode: 'pattern',
  viewing: 'parallel',
  invertDepth: false,
  depthMin: 0,
  depthMax: 0.7,
  fit: 'contain',
  randomDot: {
    density: 0.5,
    seed: 1,
    colored: true,
    foreground: '#000000',
    background: '#ffffff',
    palette: ['#e63946', '#f1c40f', '#2a9d8f', '#457b9d', '#8338ec', '#ffffff'],
  },
  pattern: { tileScale: 1 },
  helperDots: true,
};

/** Completes stored (possibly older, partial) parameters with the defaults. */
export function withDefaultParams(p: Partial<StereogramParams>): StereogramParams {
  return { ...DEFAULT_PARAMS, ...p, randomDot: { ...DEFAULT_PARAMS.randomDot, ...p.randomDot } };
}
