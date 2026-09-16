import { describe, expect, it } from 'vitest';
import { manifestVersion, upsert } from './manifest.mjs';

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

  it('version depends on content, not order', () => {
    expect(manifestVersion([a, b])).toBe(manifestVersion([b, a]));
    expect(manifestVersion([a, b])).not.toBe(manifestVersion([a, { ...b, sha256: '3' }]));
    expect(manifestVersion([a])).toMatch(/^[0-9a-f]{16}$/);
  });
});
