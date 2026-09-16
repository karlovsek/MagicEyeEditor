import { describe, expect, it } from 'vitest';
import { createMask } from './create';
import { compose } from './compose';

function base() {
  const m = createMask(4, 1);
  m.data.set([0, 100, 200, 255]);
  return m;
}

function layer() {
  const l = createMask(2, 1);
  l.data.set([150, 150]);
  return l;
}

describe('compose', () => {
  it('max keeps the brighter value, min the darker', () => {
    expect(Array.from(compose(base(), layer(), { mode: 'max', dx: 1, dy: 0, opacity: 1 }).data)).toEqual([0, 150, 200, 255]);
    expect(Array.from(compose(base(), layer(), { mode: 'min', dx: 1, dy: 0, opacity: 1 }).data)).toEqual([0, 100, 150, 255]);
  });

  it('replace overwrites, add and subtract clamp', () => {
    expect(Array.from(compose(base(), layer(), { mode: 'replace', dx: 1, dy: 0, opacity: 1 }).data)).toEqual([0, 150, 150, 255]);
    expect(Array.from(compose(base(), layer(), { mode: 'add', dx: 2, dy: 0, opacity: 1 }).data)).toEqual([0, 100, 255, 255]);
    expect(Array.from(compose(base(), layer(), { mode: 'subtract', dx: 0, dy: 0, opacity: 1 }).data)).toEqual([0, 0, 200, 255]);
  });

  it('opacity blends towards the result', () => {
    const r = compose(base(), layer(), { mode: 'replace', dx: 0, dy: 0, opacity: 0.5 });
    expect(r.data[0]).toBe(75);
    expect(r.data[1]).toBe(125);
  });

  it('clips layers that fall partly outside and does not mutate the base', () => {
    const b = base();
    const r = compose(b, layer(), { mode: 'replace', dx: 3, dy: 0, opacity: 1 });
    expect(Array.from(r.data)).toEqual([0, 100, 200, 150]);
    expect(Array.from(b.data)).toEqual([0, 100, 200, 255]);
    expect(Array.from(compose(base(), layer(), { mode: 'replace', dx: 10, dy: 5, opacity: 1 }).data)).toEqual([0, 100, 200, 255]);
  });
});
