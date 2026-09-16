import type { MaskBitmap } from './types';

export type ComposeMode = 'max' | 'min' | 'replace' | 'add' | 'subtract';

export const COMPOSE_MODES: { value: ComposeMode; label: string; description: string }[] = [
  { value: 'max', label: 'Lighten', description: 'Keeps whichever is nearer (default for stacking shapes)' },
  { value: 'replace', label: 'Replace', description: 'Layer pixels overwrite the base where the layer is non-zero' },
  { value: 'add', label: 'Add', description: 'Raises the base by the layer value' },
  { value: 'subtract', label: 'Subtract', description: 'Carves the layer out of the base' },
  { value: 'min', label: 'Darken', description: 'Keeps whichever is farther' },
];

export interface ComposeOptions {
  mode: ComposeMode;
  dx: number;
  dy: number;
  /** 0..1 blend between base and the composed result. */
  opacity: number;
}

/** Composes `layer` onto a copy of `base` at integer offset (dx, dy). Pixels outside the base are dropped. */
export function compose(base: MaskBitmap, layer: MaskBitmap, o: ComposeOptions): MaskBitmap {
  const out: MaskBitmap = { width: base.width, height: base.height, data: new Uint8ClampedArray(base.data) };
  const dx = Math.round(o.dx);
  const dy = Math.round(o.dy);
  const x0 = Math.max(0, dx);
  const y0 = Math.max(0, dy);
  const x1 = Math.min(base.width, dx + layer.width);
  const y1 = Math.min(base.height, dy + layer.height);
  if (x1 <= x0 || y1 <= y0) return out;
  const a = Math.min(1, Math.max(0, o.opacity));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * base.width + x;
      const b = base.data[i];
      const l = layer.data[(y - dy) * layer.width + (x - dx)];
      let r: number;
      switch (o.mode) {
        case 'max':
          r = Math.max(b, l);
          break;
        case 'min':
          r = Math.min(b, l);
          break;
        case 'replace':
          r = l === 0 ? b : l;
          break;
        case 'add':
          r = Math.min(255, b + l);
          break;
        case 'subtract':
          r = Math.max(0, b - l);
          break;
      }
      out.data[i] = Math.round(b + (r - b) * a);
    }
  }
  return out;
}
