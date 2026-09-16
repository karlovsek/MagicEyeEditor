import { create } from 'zustand';
import type { Camera } from 'three';
import type { ObjMesh } from '@/core/obj';

export type CameraKind = 'orthographic' | 'perspective';

export interface ZBuffer {
  data: Float32Array;
  width: number;
  height: number;
  perspective: { near: number; far: number } | null;
}

export interface ObjState {
  mesh: ObjMesh | null;
  fileName: string | null;
  cameraKind: CameraKind;
  /** Model rotation in quarter turns around x, y, z. */
  rotation: [number, number, number];
  autoRange: boolean;
  /** Manual clip range as fractions of the auto range (0 = nearest, 1 = farthest). */
  nearT: number;
  farT: number;
  invert: boolean;
  baking: boolean;
  error: string | null;
  /** Last z-buffer (already for the output size) so range changes do not re-rasterise. */
  zbuf: ZBuffer | null;
  lastRange: { near: number; far: number } | null;
  /** The live viewport camera; set by the viewport, read when baking. */
  camera: Camera | null;
  /** Bumped by the viewport when the user stops orbiting. */
  cameraVersion: number;
  set(patch: Partial<Omit<ObjState, 'set'>>): void;
}

export const useObjStore = create<ObjState>()((set) => ({
  mesh: null,
  fileName: null,
  cameraKind: 'orthographic',
  rotation: [0, 0, 0],
  autoRange: true,
  nearT: 0,
  farT: 1,
  invert: false,
  baking: false,
  error: null,
  zbuf: null,
  lastRange: null,
  camera: null,
  cameraVersion: 0,
  set: (patch) => set(patch),
}));

if (import.meta.env.DEV) Object.assign(window, { __obj: useObjStore });
