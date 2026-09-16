import { computeBounds, type ObjMesh } from './parse';

/** Centres the mesh at the origin and scales its longest side to 1. Indices are shared. */
export function normalizeMesh(mesh: ObjMesh): ObjMesh {
  const { min, max } = mesh.bounds;
  const centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const scale = extent > 0 ? 1 / extent : 1;
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (mesh.positions[i] - centre[0]) * scale;
    positions[i + 1] = (mesh.positions[i + 1] - centre[1]) * scale;
    positions[i + 2] = (mesh.positions[i + 2] - centre[2]) * scale;
  }
  return { positions, indices: mesh.indices, bounds: computeBounds(positions) };
}
