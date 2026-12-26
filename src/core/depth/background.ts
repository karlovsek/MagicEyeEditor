import { createMask } from '../mask/create';
import { fillPolygon, type Point } from '../mask/draw';
import type { MaskBitmap } from '../mask/types';
import { normalizeDepth } from './postprocess';
import type { DepthMap } from './types';

export type BackgroundMode = 'none' | 'lasso' | 'threshold' | 'segment';

export interface BackgroundOptions {
  bgMode: BackgroundMode;
  /** Outline in full-image coordinates. */
  lasso: Point[];
  /** Region of the image the depth map covers; null = all of it. */
  crop: { x: number; y: number } | null;
  /** Subject mask in depth map coordinates. */
  samMask: MaskBitmap | null;
  /** Normalised cut-off, measured after inversion. */
  bgThreshold: number;
  invert: boolean;
}

/** Mask of what to keep (0 = background) for `depthToMask`, or null to keep everything. */
export function depthBackground(d: DepthMap, o: BackgroundOptions): MaskBitmap | null {
  if (o.bgMode === 'segment') return o.samMask;
  if (o.bgMode === 'lasso' && o.lasso.length >= 3) {
    const bg = createMask(d.width, d.height);
    const { x: ox, y: oy } = o.crop ?? { x: 0, y: 0 };
    fillPolygon(bg, o.lasso.map((p) => ({ x: p.x - ox, y: p.y - oy })), 255);
    return bg;
  }
  if (o.bgMode === 'threshold') {
    const { data } = normalizeDepth(d);
    const bg = createMask(d.width, d.height);
    const cut = o.invert ? 1 - o.bgThreshold : o.bgThreshold;
    for (let i = 0; i < data.length; i++) bg.data[i] = (o.invert ? data[i] <= cut : data[i] >= cut) ? 255 : 0;
    return bg;
  }
  return null;
}
