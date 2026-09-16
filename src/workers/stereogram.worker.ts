import { expose } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import { renderStereogram, type StereogramParams } from '@/core/stereogram';
import { rasterizeDepth, type ObjMesh } from '@/core/obj';

export interface StereogramApi {
  render(mask: MaskBitmap, params: StereogramParams, pattern?: RgbaBitmap | null): RgbaBitmap;
  /** Software z-buffer of a mesh; see core/obj/rasterize. */
  rasterizeObj(mesh: ObjMesh, viewProj: Float32Array, width: number, height: number): Float32Array;
}

const api: StereogramApi = {
  render(mask, params, pattern) {
    return renderStereogram(mask, params, pattern ?? null);
  },
  rasterizeObj(mesh, viewProj, width, height) {
    return rasterizeDepth(mesh, viewProj, width, height);
  },
};

expose(api);
