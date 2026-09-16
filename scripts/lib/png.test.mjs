import { describe, expect, it } from 'vitest';
import { crc32, decodePng, encodePng, pngSize, readPngChunks } from './png.mjs';

describe('png', () => {
  it('crc32 of "IEND" is the well-known constant', () => {
    expect(crc32('IEND')).toBe(0xae426082);
  });

  it('encodes a gray image with a valid signature, IHDR and CRCs, and decodes it back', () => {
    const data = Uint8Array.from([0, 128, 255, 64, 32, 16]);
    const png = encodePng({ width: 3, height: 2, channels: 1, data });
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const chunks = readPngChunks(png);
    expect(chunks.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    expect(chunks.every((c) => c.crcOk)).toBe(true);
    expect(pngSize(png)).toEqual({ width: 3, height: 2 });
    const back = decodePng(png);
    expect(back.channels).toBe(1);
    expect(Array.from(back.data)).toEqual(Array.from(data));
  });

  it('round-trips RGB data', () => {
    const data = new Uint8Array(2 * 2 * 3).map((_, i) => (i * 37) & 255);
    const back = decodePng(encodePng({ width: 2, height: 2, channels: 3, data }));
    expect(back.channels).toBe(3);
    expect(Array.from(back.data)).toEqual(Array.from(data));
  });

  it('rejects mismatched data length', () => {
    expect(() => encodePng({ width: 2, height: 2, channels: 1, data: new Uint8Array(3) })).toThrow();
  });
});
