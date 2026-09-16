import type { RgbaBitmap } from '../mask/types';
import { addTextChunk, encodeRgbaPng, isPng, readTextChunks } from '../png';
import type { StereogramParams } from './types';

export const METADATA_KEYWORD = 'magiceye';

export interface StereogramMetadata {
  app: 'MagicEyeEditor';
  version: 1;
  params: StereogramParams;
  maskId: string | null;
  patternId: string | null;
  maskName: string;
  createdAt: string;
}

/** PNG with the render parameters embedded as an iTXt chunk so the image can be re-opened later. */
export function encodeStereogramPng(img: RgbaBitmap, meta: StereogramMetadata): Uint8Array {
  return addTextChunk(encodeRgbaPng(img), METADATA_KEYWORD, JSON.stringify(meta));
}

export function readStereogramMetadata(png: Uint8Array): StereogramMetadata | null {
  if (!isPng(png)) return null;
  let text: string | undefined;
  try {
    text = readTextChunks(png)[METADATA_KEYWORD];
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as Partial<StereogramMetadata>;
    if (parsed.app !== 'MagicEyeEditor' || !parsed.params || typeof parsed.params !== 'object') return null;
    return {
      app: 'MagicEyeEditor',
      version: 1,
      params: parsed.params,
      maskId: parsed.maskId ?? null,
      patternId: parsed.patternId ?? null,
      maskName: parsed.maskName ?? '',
      createdAt: parsed.createdAt ?? '',
    };
  } catch {
    return null;
  }
}
