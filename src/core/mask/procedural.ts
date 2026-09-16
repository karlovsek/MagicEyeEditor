import { createMask } from './create';
import type { MaskBitmap } from './types';

export const PROCEDURAL_KINDS = ['sphere', 'cone', 'ripples', 'steps', 'saddle', 'donut'] as const;
export type ProceduralKind = (typeof PROCEDURAL_KINDS)[number];

/**
 * Height field z(u, v) ∈ [0, 1] for normalised coordinates u, v ∈ [-1, 1] (centre = 0).
 * 0 means background.
 */
function heightField(kind: ProceduralKind, u: number, v: number): number {
  const r = Math.hypot(u, v);
  switch (kind) {
    case 'sphere': {
      const R = 0.8;
      return r >= R ? 0 : Math.sqrt(1 - (r / R) * (r / R));
    }
    case 'cone': {
      const R = 0.85;
      return r >= R ? 0 : 1 - r / R;
    }
    case 'ripples': {
      const R = 0.9;
      if (r >= R) return 0;
      const wave = 0.5 + 0.5 * Math.cos(r * 18);
      return (0.25 + 0.75 * wave) * (1 - r / R) + 0.05;
    }
    case 'steps': {
      const d = Math.max(Math.abs(u), Math.abs(v));
      if (d >= 0.9) return 0;
      const step = Math.min(4, Math.floor((0.9 - d) / 0.18));
      return (step + 1) / 5;
    }
    case 'saddle': {
      if (Math.abs(u) > 0.85 || Math.abs(v) > 0.85) return 0;
      const s = 0.5 + 0.5 * ((u * u - v * v) / 0.7225);
      return 0.15 + 0.85 * Math.min(1, Math.max(0, s));
    }
    case 'donut': {
      const R = 0.6;
      const tube = 0.3;
      const d = Math.abs(r - R);
      if (d >= tube) return 0;
      return Math.sqrt(1 - (d / tube) * (d / tube));
    }
  }
}

export function proceduralMask(kind: ProceduralKind, width: number, height: number): MaskBitmap {
  const m = createMask(width, height);
  const half = Math.min(width, height) / 2;
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  for (let y = 0; y < height; y++) {
    const v = (y - cy) / half;
    for (let x = 0; x < width; x++) {
      const u = (x - cx) / half;
      m.data[y * width + x] = Math.round(255 * Math.min(1, Math.max(0, heightField(kind, u, v))));
    }
  }
  return m;
}
