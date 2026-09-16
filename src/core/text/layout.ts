import type { LaidOutLine, TextLayout, TextLayoutOptions } from './types';

/** Approximate ascent as a fraction of font size, used to place the first baseline. */
const ASCENT = 0.8;

/**
 * Lays out multi-line text. `measure` returns the advance width of a line without letter
 * spacing (e.g. `ctx.measureText(line).width`); spacing is added here so layout stays pure.
 */
export function layoutText(text: string, o: TextLayoutOptions, measure: (line: string) => number): TextLayout {
  const rawLines = text.split(/\r?\n/);
  const lineHeightPx = o.fontSize * o.lineHeight;
  const widths = rawLines.map((line) => (line ? measure(line) + o.letterSpacing * Math.max(0, line.length - 1) : 0));
  const contentWidth = Math.max(0, ...widths);
  const width = contentWidth + 2 * o.padding;
  const height = rawLines.length * lineHeightPx + 2 * o.padding;
  // Centre the glyph box inside the line box.
  const firstBaseline = o.padding + (lineHeightPx - o.fontSize) / 2 + o.fontSize * ASCENT;

  const lines: LaidOutLine[] = rawLines.map((line, i) => {
    const w = widths[i];
    let x = o.padding;
    if (o.align === 'center') x += (contentWidth - w) / 2;
    else if (o.align === 'right') x += contentWidth - w;
    return { text: line, x, baselineY: firstBaseline + i * lineHeightPx, width: w };
  });

  return { lines, width, height };
}
