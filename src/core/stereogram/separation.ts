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
