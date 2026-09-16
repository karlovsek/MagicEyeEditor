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

export const DEFAULT_PARAMS: StereogramParams = {
  width: 800,
  height: 600,
  dpi: 72,
  eyeSepInches: 2.5,
  mu: 1 / 3,
  mode: 'random-dot',
  viewing: 'parallel',
  invertDepth: false,
  depthMin: 0,
  depthMax: 1,
  fit: 'contain',
  randomDot: {
    density: 0.5,
    seed: 1,
    colored: false,
    foreground: '#000000',
    background: '#ffffff',
    palette: ['#e63946', '#f1c40f', '#2a9d8f', '#457b9d', '#8338ec', '#ffffff'],
  },
  pattern: { tileScale: 1 },
  helperDots: true,
};
