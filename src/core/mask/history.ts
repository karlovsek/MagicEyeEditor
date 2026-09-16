import { clipRect, type Rect } from './draw';
import type { MaskBitmap } from './types';

interface Patch {
  rect: Rect;
  before: Uint8ClampedArray;
  after: Uint8ClampedArray;
}

function extract(data: Uint8ClampedArray, width: number, r: Rect): Uint8ClampedArray {
  const out = new Uint8ClampedArray(r.w * r.h);
  for (let y = 0; y < r.h; y++) out.set(data.subarray((r.y + y) * width + r.x, (r.y + y) * width + r.x + r.w), y * r.w);
  return out;
}

function apply(m: MaskBitmap, r: Rect, pixels: Uint8ClampedArray): void {
  for (let y = 0; y < r.h; y++) m.data.set(pixels.subarray(y * r.w, (y + 1) * r.w), (r.y + y) * m.width + r.x);
}

/**
 * Undo/redo for mask edits as rectangular patches. Call `begin` before an edit (snapshots the
 * mask), then `commit` with the dirty rect afterwards.
 */
export class MaskHistory {
  private undoStack: Patch[] = [];
  private redoStack: Patch[] = [];
  private snapshot: Uint8ClampedArray | null = null;

  constructor(private readonly limit = 50) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  begin(m: MaskBitmap): void {
    this.snapshot = new Uint8ClampedArray(m.data);
  }

  commit(m: MaskBitmap, dirty: Rect | null): void {
    const snap = this.snapshot;
    this.snapshot = null;
    if (!snap || !dirty) return;
    const r = clipRect(dirty, m.width, m.height);
    if (!r) return;
    this.undoStack.push({ rect: r, before: extract(snap, m.width, r), after: extract(m.data, m.width, r) });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(m: MaskBitmap): boolean {
    const p = this.undoStack.pop();
    if (!p) return false;
    apply(m, p.rect, p.before);
    this.redoStack.push(p);
    return true;
  }

  redo(m: MaskBitmap): boolean {
    const p = this.redoStack.pop();
    if (!p) return false;
    apply(m, p.rect, p.after);
    this.undoStack.push(p);
    return true;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.snapshot = null;
  }
}
