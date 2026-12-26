/** Closed SVG area path (100 × 100 viewBox) of a histogram on a logarithmic scale. */
export function histogramPath(h: Uint32Array): string {
  const max = Math.log1p(Math.max(1, ...h));
  const pts = Array.from(h, (v, i) => `${(i / (h.length - 1)) * 100},${100 - (Math.log1p(v) / max) * 100}`);
  return `M0,100 L${pts.join(' L')} L100,100 Z`;
}
