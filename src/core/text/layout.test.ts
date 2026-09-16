import { describe, expect, it } from 'vitest';
import { layoutText } from './layout';

const measure = (fontSize: number) => (line: string) => line.length * fontSize * 0.5;

describe('layoutText', () => {
  it('centres lines of different width and stacks them by line height', () => {
    const o = { fontSize: 20, lineHeight: 1.2, letterSpacing: 0, align: 'center' as const, padding: 10 };
    const r = layoutText('abcd\nab', o, measure(20));
    // widest line: 4 chars × 10 = 40; content width 40; total 60 with padding.
    expect(r.width).toBe(60);
    expect(r.height).toBe(10 * 2 + 2 * 24);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0].x).toBe(10);
    expect(r.lines[1].x).toBe(10 + (40 - 20) / 2);
    expect(r.lines[1].baselineY - r.lines[0].baselineY).toBe(24);
    expect(r.lines[0].baselineY).toBeGreaterThan(10);
    expect(r.lines[0].baselineY).toBeLessThan(10 + 24);
  });

  it('aligns left and right', () => {
    const o = { fontSize: 10, lineHeight: 1, letterSpacing: 0, padding: 0 };
    const left = layoutText('aaaa\naa', { ...o, align: 'left' }, measure(10));
    const right = layoutText('aaaa\naa', { ...o, align: 'right' }, measure(10));
    expect(left.lines[1].x).toBe(0);
    expect(right.lines[1].x).toBe(10);
  });

  it('adds letter spacing between characters', () => {
    const o = { fontSize: 10, lineHeight: 1, letterSpacing: 2, align: 'left' as const, padding: 0 };
    const r = layoutText('abc', o, measure(10));
    expect(r.lines[0].width).toBe(15 + 2 * 2);
  });

  it('treats empty input as a single empty line', () => {
    const r = layoutText('', { fontSize: 10, lineHeight: 1, letterSpacing: 0, align: 'left', padding: 4 }, measure(10));
    expect(r.lines).toHaveLength(1);
    expect(r.width).toBe(8);
  });
});
