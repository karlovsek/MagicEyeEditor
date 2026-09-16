import { describe, expect, it } from 'vitest';
import { createMask } from '../mask/create';
import {
  addTextChunk,
  decodePngToMask,
  decodePngToRgba,
  encodeDepthPng16,
  encodeMaskPng,
  encodeRgbaPng,
  readTextChunks,
} from './index';

describe('png codec', () => {
  it('round-trips an 8-bit mask', () => {
    const m = createMask(3, 2);
    m.data.set([0, 50, 100, 150, 200, 255]);
    const back = decodePngToMask(encodeMaskPng(m));
    expect(back.width).toBe(3);
    expect(back.height).toBe(2);
    expect(Array.from(back.data)).toEqual([0, 50, 100, 150, 200, 255]);
  });

  it('encodes 16-bit depth and decodes it scaled to 8 bits', () => {
    const png = encodeDepthPng16({ width: 2, height: 1, data: Uint16Array.from([65535, 32768]) });
    const back = decodePngToMask(png);
    expect(Array.from(back.data)).toEqual([255, 128]);
  });

  it('round-trips RGBA and converts RGBA to a luminance mask', () => {
    const img = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 128]) };
    const png = encodeRgbaPng(img);
    const rgba = decodePngToRgba(png);
    expect(Array.from(rgba.data)).toEqual(Array.from(img.data));
    const mask = decodePngToMask(png);
    expect(mask.data[0]).toBe(76);
    expect(mask.data[1]).toBe(29);
  });

  it('adds and reads a UTF-8 text chunk without breaking the image', () => {
    const m = createMask(2, 2, 9);
    const png = addTextChunk(encodeMaskPng(m), 'magiceye', '{"name":"Süße Kugel ✓"}');
    expect(readTextChunks(png)).toEqual({ magiceye: '{"name":"Süße Kugel ✓"}' });
    expect(Array.from(decodePngToMask(png).data)).toEqual([9, 9, 9, 9]);
  });

  it('returns an empty record when there are no text chunks', () => {
    expect(readTextChunks(encodeMaskPng(createMask(1, 1)))).toEqual({});
  });
});
