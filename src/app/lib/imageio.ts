import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import { maskToRgba } from '@/core/mask/convert';
import { resizeRgba } from '@/core/mask/resize';

/** Decodes any browser-supported image (PNG/JPEG/WebP/…) into an RGBA bitmap. */
export async function fileToRgba(file: Blob, maxSide?: number): Promise<RgbaBitmap> {
  const bmp = await createImageBitmap(file);
  let w = bmp.width;
  let h = bmp.height;
  if (maxSide && Math.max(w, h) > maxSide) {
    const s = maxSide / Math.max(w, h);
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
  }
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const data = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: data.data };
}

/** Decodes in-memory image file bytes into an RGBA bitmap. */
export function bytesToRgba(bytes: Uint8Array, mime: string): Promise<RgbaBitmap> {
  return fileToRgba(new Blob([bytes as BlobPart], { type: mime }));
}

export function rgbaToImageData(img: RgbaBitmap): ImageData {
  const view = new Uint8ClampedArray(img.data.buffer as ArrayBuffer, img.data.byteOffset, img.data.length);
  return new ImageData(view, img.width, img.height);
}

export function drawRgbaToCanvas(canvas: HTMLCanvasElement, img: RgbaBitmap): void {
  if (canvas.width !== img.width) canvas.width = img.width;
  if (canvas.height !== img.height) canvas.height = img.height;
  canvas.getContext('2d')!.putImageData(rgbaToImageData(img), 0, 0);
}

export function drawMaskToCanvas(canvas: HTMLCanvasElement, m: MaskBitmap): void {
  drawRgbaToCanvas(canvas, maskToRgba(m));
}

export async function rgbaToBlob(img: RgbaBitmap, type = 'image/png', quality?: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(img.width, img.height);
  canvas.getContext('2d')!.putImageData(rgbaToImageData(img), 0, 0);
  return canvas.convertToBlob({ type, quality });
}

/** PNG thumbnail bytes whose longest side is `size`. */
export async function makeThumb(img: RgbaBitmap, size: number): Promise<Uint8Array> {
  const s = size / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * Math.min(1, s)));
  const h = Math.max(1, Math.round(img.height * Math.min(1, s)));
  const small = resizeRgba(img, w, h);
  const blob = await rgbaToBlob(small, 'image/png');
  return new Uint8Array(await blob.arrayBuffer());
}

/** Base64 data URL; fine for small images such as thumbnails. */
export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:${mime};base64,${btoa(bin)}`;
}
