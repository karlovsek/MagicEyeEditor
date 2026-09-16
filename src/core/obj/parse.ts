export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface ObjMesh {
  /** xyz triples. */
  positions: Float32Array;
  /** Triangle list, 0-based. */
  indices: Uint32Array;
  bounds: Bounds;
}

export function computeBounds(positions: Float32Array): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max };
}

/**
 * Tolerant Wavefront OBJ parser: `v` and `f` only (materials, normals, uvs, groups ignored).
 * Supports `a`, `a/b`, `a/b/c`, `a//c` vertex references, negative (relative) indices and n-gons
 * (fan-triangulated).
 */
export function parseObj(text: string): ObjMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const lines = text.split(/\r?\n/);
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln].trim();
    if (!line || line[0] === '#') continue;
    const parts = line.split(/\s+/);
    const key = parts[0];
    if (key === 'v') {
      if (parts.length < 4) throw new Error(`OBJ line ${ln + 1}: vertex needs three coordinates`);
      positions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (key === 'f') {
      const vertexCount = positions.length / 3;
      const face: number[] = [];
      for (let i = 1; i < parts.length; i++) {
        const ref = parts[i].split('/')[0];
        if (ref === '') continue;
        let idx = Number.parseInt(ref, 10);
        if (Number.isNaN(idx)) throw new Error(`OBJ line ${ln + 1}: bad vertex index "${parts[i]}"`);
        idx = idx < 0 ? vertexCount + idx : idx - 1;
        if (idx < 0 || idx >= vertexCount) throw new Error(`OBJ line ${ln + 1}: vertex index ${parts[i]} out of range`);
        face.push(idx);
      }
      for (let i = 1; i + 1 < face.length; i++) indices.push(face[0], face[i], face[i + 1]);
    }
  }
  if (indices.length === 0) throw new Error('OBJ contains no faces');
  const pos = Float32Array.from(positions);
  return { positions: pos, indices: Uint32Array.from(indices), bounds: computeBounds(pos) };
}
