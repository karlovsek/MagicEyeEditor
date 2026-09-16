import type { StereogramParams } from './types';

/** Eye separation in pixels: E = dpi × inches (paper: 72 dpi × 2.5 in = 180 px). */
export function eyeSeparationPx(dpi: number, eyeSepInches: number): number {
  return Math.round(dpi * eyeSepInches);
}

/**
 * Stereo separation for a point at depth z ∈ [0, 1] (0 = far plane, 1 = nearest),
 * Thimbleby–Inglis–Witten: s(z) = round(((1 − μz) E) / (2 − μz)).
 */
export function separation(z: number, E: number, mu: number): number {
  return Math.round(((1 - mu * z) * E) / (2 - mu * z));
}

export interface ViewingInfo {
  /** Background (far-plane) repeat s(0) in output pixels. */
  repeatPx: number;
  /** Separation at the nearest rendered depth, s(depthMax). */
  nearPx: number;
  /** repeatPx − nearPx: how far the nearest points shift between the two eyes. */
  disparityPx: number;
  /** disparityPx / repeatPx; under ~0.15 is easy to fuse. */
  disparityRatio: number;
  /** Physical repeat on a device that shows `dpi` pixels per inch. */
  repeatCm: number;
}

/** Summarises how demanding an image will be to view, for status readouts and hints. */
export function viewingInfo(p: Pick<StereogramParams, 'dpi' | 'eyeSepInches' | 'mu' | 'depthMax'>): ViewingInfo {
  const E = eyeSeparationPx(p.dpi, p.eyeSepInches);
  const repeatPx = separation(0, E, p.mu);
  const nearPx = separation(p.depthMax, E, p.mu);
  const disparityPx = repeatPx - nearPx;
  return {
    repeatPx,
    nearPx,
    disparityPx,
    disparityRatio: repeatPx > 0 ? disparityPx / repeatPx : 0,
    repeatCm: (repeatPx / p.dpi) * 2.54,
  };
}
