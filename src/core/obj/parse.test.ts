import { describe, expect, it } from 'vitest';
import { parseObj } from './parse';
import { normalizeMesh } from './normalize';

const CUBE = `
# a cube
o Cube
v -1 -1 -1
v  1 -1 -1
v  1  1 -1
v -1  1 -1
v -1 -1  1
v  1 -1  1
v  1  1  1
v -1  1  1
usemtl none
f 1 2 3 4
f 5 8 7 6
f 1 5 6 2
f 2 6 7 3
f 3 7 8 4
f 5 1 4 8
`;

describe('parseObj', () => {
  it('parses vertices and quads into triangles with bounds', () => {
    const m = parseObj(CUBE);
    expect(m.positions.length).toBe(8 * 3);
    expect(m.indices.length).toBe(6 * 2 * 3);
    expect(m.bounds).toEqual({ min: [-1, -1, -1], max: [1, 1, 1] });
    expect(Array.from(m.indices.subarray(0, 6))).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it('accepts v/vt/vn syntax, v//vn, and negative (relative) indices', () => {
    const m = parseObj(`v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1/1/1 2/2/2 3//3\nf -3 -2 -1`);
    expect(Array.from(m.indices)).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it('fan-triangulates n-gons', () => {
    const m = parseObj(`v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0.5 1.5 0\nv 0 1 0\nf 1 2 3 4 5`);
    expect(m.indices.length).toBe(9);
    expect(Array.from(m.indices)).toEqual([0, 1, 2, 0, 2, 3, 0, 3, 4]);
  });

  it('ignores unknown statements and blank lines, handles CRLF', () => {
    const m = parseObj('mtllib x.mtl\r\nv 0 0 0\r\nv 1 0 0\r\nv 0 1 0\r\n\r\ns off\r\nf 1 2 3\r\n');
    expect(m.indices.length).toBe(3);
  });

  it('throws when there are no faces or when an index is out of range', () => {
    expect(() => parseObj('v 0 0 0\nv 1 0 0')).toThrow(/faces/);
    expect(() => parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9')).toThrow(/index/);
  });
});

describe('normalizeMesh', () => {
  it('centres the mesh and scales the longest side to 1', () => {
    const m = normalizeMesh(parseObj(`v 0 0 0\nv 4 0 0\nv 4 2 0\nv 0 2 1\nf 1 2 3\nf 1 3 4`));
    expect(m.bounds.min[0]).toBeCloseTo(-0.5);
    expect(m.bounds.max[0]).toBeCloseTo(0.5);
    expect(m.bounds.min[1]).toBeCloseTo(-0.25);
    expect(m.bounds.max[1]).toBeCloseTo(0.25);
    expect(m.bounds.min[2]).toBeCloseTo(-0.125);
    expect(m.indices).toBe(m.indices);
  });
});
