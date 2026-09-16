import { describe, expect, it } from 'vitest';
import { jpegSize } from './jpeg.mjs';

function minimalJpeg(width, height) {
  // SOI, APP0 (length 16), SOF0 (length 17: precision + h + w + 3 comps × 3 bytes)
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00];
  const sof0 = [0xff, 0xc0, 0x00, 0x11, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Uint8Array.from([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9]);
}

describe('jpegSize', () => {
  it('reads dimensions from the SOF0 marker', () => {
    expect(jpegSize(minimalJpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(jpegSize(minimalJpeg(1, 300))).toEqual({ width: 1, height: 300 });
  });

  it('returns null for non-JPEG data', () => {
    expect(jpegSize(Uint8Array.from([137, 80, 78, 71]))).toBeNull();
  });
});
