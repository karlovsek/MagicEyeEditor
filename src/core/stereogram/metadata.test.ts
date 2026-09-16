import { describe, expect, it } from 'vitest';
import { encodeMaskPng } from '../png';
import { createMask } from '../mask/create';
import { DEFAULT_PARAMS } from './types';
import { encodeStereogramPng, readStereogramMetadata, type StereogramMetadata } from './metadata';

const img = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(200) };
const meta: StereogramMetadata = {
  app: 'MagicEyeEditor',
  version: 1,
  params: { ...DEFAULT_PARAMS, width: 320, height: 200 },
  maskId: 'msk_1',
  patternId: null,
  maskName: 'Sphere',
  createdAt: '2026-09-16T10:00:00.000Z',
};

describe('stereogram metadata', () => {
  it('round-trips through the PNG', () => {
    const png = encodeStereogramPng(img, meta);
    expect(readStereogramMetadata(png)).toEqual(meta);
  });

  it('returns null when the chunk is missing, for non-PNG data, and for malformed JSON', () => {
    expect(readStereogramMetadata(encodeMaskPng(createMask(1, 1)))).toBeNull();
    expect(readStereogramMetadata(Uint8Array.from([1, 2, 3]))).toBeNull();
    const bad = encodeStereogramPng(img, meta);
    // Corrupt the JSON payload inside the chunk (flip a brace).
    const idx = bad.indexOf('{'.charCodeAt(0), 40);
    bad[idx] = 'x'.charCodeAt(0);
    expect(readStereogramMetadata(bad)).toBeNull();
  });
});
