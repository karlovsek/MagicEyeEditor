import { describe, expect, it } from 'vitest';
import { manifestVersion, pruneGallery, upsert } from './manifest.mjs';

const a = { id: 'a', kind: 'mask', name: 'A', file: 'x', mime: 'image/png', width: 1, height: 1, sha256: '1', origin: 'sample' };
const b = { ...a, id: 'b', name: 'B', sha256: '2' };

describe('manifest', () => {
  it('upsert appends new ids and replaces existing ones without mutating the input', () => {
    const one = upsert([], a);
    const two = upsert(one, b);
    expect(two.map((e) => e.id)).toEqual(['a', 'b']);
    const replaced = upsert(two, { ...a, name: 'A2' });
    expect(replaced.find((e) => e.id === 'a').name).toBe('A2');
    expect(two.find((e) => e.id === 'a').name).toBe('A');
    expect(replaced).toHaveLength(2);
  });

  it('keeps the best-rated gallery entries of each kind and every sample', () => {
    const esb = (id, kind, rating) => ({ ...a, id, kind, rating, origin: 'esb' });
    const entries = [a, esb('m1', 'mask', 5), esb('m2', 'mask', 9), esb('p1', 'pattern', 7), esb('p2', 'pattern', undefined), esb('p3', 'pattern', 8)];
    const { kept, removed } = pruneGallery(entries, { mask: 1, pattern: 2 });
    expect(kept.map((e) => e.id)).toEqual(['a', 'm2', 'p1', 'p3']);
    expect(removed.map((e) => e.id)).toEqual(['m1', 'p2']);
  });

  it('version depends on content, not order', () => {
    expect(manifestVersion([a, b])).toBe(manifestVersion([b, a]));
    expect(manifestVersion([a, b])).not.toBe(manifestVersion([a, { ...b, sha256: '3' }]));
    expect(manifestVersion([a])).toMatch(/^[0-9a-f]{16}$/);
  });
});
