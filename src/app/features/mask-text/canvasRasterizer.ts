import type { MaskBitmap } from '@/core/mask/types';
import { createMask } from '@/core/mask/create';
import { layoutText, type FontSpec, type TextLayout, type TextLayoutOptions } from '@/core/text';
import { cssFont } from './fonts';

export interface RasterizeOptions {
  text: string;
  font: FontSpec;
  layout: TextLayoutOptions;
  width: number;
  height: number;
  /** Scale the font so the text block fills the canvas (keeps `padding` as a margin). */
  fit: boolean;
}

interface Ctx2D {
  font: string;
  letterSpacing?: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): TextMetrics;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
}

function makeCanvas(w: number, h: number): { ctx: Ctx2D } {
  const canvas = new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
  const ctx = canvas.getContext('2d') as unknown as Ctx2D | null;
  if (!ctx) throw new Error('2D canvas is not available');
  return { ctx };
}

function configure(ctx: Ctx2D, font: FontSpec, sizePx: number, letterSpacing: number): void {
  ctx.font = cssFont(font.family, font.weight, font.italic, sizePx);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
}

/** Makes sure a web font is available to canvas before drawing with it. */
export async function ensureFontLoaded(font: FontSpec, sizePx = 32): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await document.fonts.load(cssFont(font.family, font.weight, font.italic, sizePx));
  } catch {
    // System fonts are not in document.fonts; drawing still works.
  }
}

/** Draws white text on black and returns the coverage as a mask (255 = fully inside a glyph). */
export async function rasterizeText(o: RasterizeOptions): Promise<{ mask: MaskBitmap; layout: TextLayout; fontSize: number }> {
  await ensureFontLoaded(o.font);
  const { ctx } = makeCanvas(o.width, o.height);
  let fontSize = o.layout.fontSize;
  // The canvas letterSpacing property already spaces glyphs, so measure with it applied and let the
  // pure layout treat spacing as zero to avoid counting it twice.
  const layoutOpts = (size: number): TextLayoutOptions => ({ ...o.layout, fontSize: size, letterSpacing: 0 });
  configure(ctx, o.font, fontSize, o.layout.letterSpacing);
  let layout = layoutText(o.text, layoutOpts(fontSize), (line) => ctx.measureText(line).width);

  if (o.fit && layout.width > 0 && layout.height > 0) {
    const inner = Math.max(1, layout.width - 2 * o.layout.padding);
    const innerH = Math.max(1, layout.height - 2 * o.layout.padding);
    const scale = Math.min((o.width - 2 * o.layout.padding) / inner, (o.height - 2 * o.layout.padding) / innerH);
    fontSize = Math.max(4, Math.floor(fontSize * scale));
    configure(ctx, o.font, fontSize, o.layout.letterSpacing * scale);
    layout = layoutText(o.text, layoutOpts(fontSize), (line) => ctx.measureText(line).width);
  }

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, o.width, o.height);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const ox = (o.width - layout.width) / 2;
  const oy = (o.height - layout.height) / 2;
  for (const line of layout.lines) {
    if (line.text) ctx.fillText(line.text, ox + line.x, oy + line.baselineY);
  }

  const img = ctx.getImageData(0, 0, o.width, o.height);
  const mask = createMask(o.width, o.height);
  const n = o.width * o.height;
  for (let i = 0; i < n; i++) mask.data[i] = img.data[i * 4];
  return { mask, layout, fontSize };
}
