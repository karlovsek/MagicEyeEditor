import { expose } from 'comlink';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import { renderStereogram, type StereogramParams } from '@/core/stereogram';

export interface StereogramApi {
  render(mask: MaskBitmap, params: StereogramParams, pattern?: RgbaBitmap | null): RgbaBitmap;
}

const api: StereogramApi = {
  render(mask, params, pattern) {
    return renderStereogram(mask, params, pattern ?? null);
  },
};

expose(api);
