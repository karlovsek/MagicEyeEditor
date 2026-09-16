/**
 * 8-bit grayscale depth mask. `0` = far / background, `255` = nearest to the viewer.
 * Row-major, `data.length === width * height`.
 */
export interface MaskBitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** RGBA bitmap, row-major, `data.length === width * height * 4`. Structurally compatible with ImageData. */
export interface RgbaBitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
