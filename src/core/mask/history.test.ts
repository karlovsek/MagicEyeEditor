import { describe, expect, it } from 'vitest';
import { createMask } from './create';
import { fillRect } from './draw';
import { MaskHistory } from './history';

describe('MaskHistory', () => {
  it('undoes and redoes a change restoring exact pixels', () => {
    const m = createMask(4, 4, 7);
    const h = new MaskHistory();
    expect(h.canUndo).toBe(false);
    h.begin(m);
    const dirty = fillRect(m, 1, 1, 3, 3, 250);
    h.commit(m, dirty);
    expect(h.canUndo).toBe(true);
    expect(h.undo(m)).toBe(true);
    expect(Array.from(m.data)).toEqual(new Array(16).fill(7));
    expect(h.canRedo).toBe(true);
    expect(h.redo(m)).toBe(true);
    expect(m.data[1 * 4 + 1]).toBe(250);
    expect(m.data[0]).toBe(7);
  });

  it('a new commit clears the redo stack', () => {
    const m = createMask(2, 2);
    const h = new MaskHistory();
    h.begin(m);
    h.commit(m, fillRect(m, 0, 0, 1, 1, 1));
    h.undo(m);
    h.begin(m);
    h.commit(m, fillRect(m, 1, 1, 2, 2, 2));
    expect(h.canRedo).toBe(false);
    expect(h.undo(m)).toBe(true);
    expect(h.undo(m)).toBe(false);
  });

  it('caps the number of undo steps', () => {
    const m = createMask(2, 1);
    const h = new MaskHistory(2);
    for (let i = 1; i <= 3; i++) {
      h.begin(m);
      h.commit(m, fillRect(m, 0, 0, 1, 1, i));
    }
    expect(h.undo(m)).toBe(true);
    expect(h.undo(m)).toBe(true);
    expect(h.undo(m)).toBe(false);
    expect(m.data[0]).toBe(1);
  });

  it('ignores commits with an empty dirty rect', () => {
    const m = createMask(2, 1);
    const h = new MaskHistory();
    h.begin(m);
    h.commit(m, null);
    expect(h.canUndo).toBe(false);
  });
});
