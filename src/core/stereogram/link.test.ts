import { describe, expect, it } from 'vitest';
import { levelGeometry, linkScanline } from './link';
import { separation } from './separation';
import { mulberry32 } from './prng';

const E = 180;
const mu = 1 / 3;
/** Mask level v stands for depth v / 255. */
const geometry = levelGeometry(Float32Array.from({ length: 256 }, (_, v) => v / 255), E, mu);

describe('linkScanline', () => {
  it('links every pixel of a flat far plane with period s(0)', () => {
    const w = 400;
    const s0 = separation(0, E, mu);
    const row = new Uint8ClampedArray(w);
    const same = new Int32Array(w);
    linkScanline(row, same, 0, geometry);
    for (let x = 0; x + s0 < w; x++) expect(same[x]).toBe(x + s0);
  });

  it('always links to the right or to itself', () => {
    const w = 300;
    const rng = mulberry32(42);
    const row = Uint8ClampedArray.from({ length: w }, () => rng() * 255);
    const same = new Int32Array(w);
    for (let y = 0; y < 4; y++) {
      linkScanline(row, same, y, geometry);
      for (let x = 0; x < w; x++) {
        expect(same[x]).toBeGreaterThanOrEqual(x);
        expect(same[x]).toBeLessThan(w);
      }
    }
  });

  it('uses the near separation s(1) inside a raised plateau', () => {
    const w = 400;
    const row = new Uint8ClampedArray(w);
    for (let x = 150; x < 250; x++) row[x] = 255;
    const same = new Int32Array(w);
    linkScanline(row, same, 0, geometry);
    const s1 = separation(1, E, mu);
    // Pixels well inside the plateau (their stereo pair also lies inside it).
    for (let x = 170; x < 175; x++) expect(same[x]).toBe(x + s1);
    // Pixels well inside the far region keep the far separation.
    const s0 = separation(0, E, mu);
    for (let x = 10; x < 20; x++) expect(same[x]).toBe(x + s0);
  });

  it('does not link far-plane pixels across a near spike (hidden surface removal)', () => {
    const w = 400;
    const row = new Uint8ClampedArray(w);
    for (let x = 200; x < 203; x++) row[x] = 255;
    const same = new Int32Array(w);
    linkScanline(row, same, 0, geometry);
    const s0 = separation(0, E, mu);
    // A far point close to the spike is hidden from one eye, so its two image pixels are not linked.
    const linkedAt = (centre: number) => same[centre - (s0 >> 1)] === centre - (s0 >> 1) + s0;
    expect(linkedAt(195)).toBe(false);
    expect(linkedAt(208)).toBe(false);
    // Farther to the side, both lines of sight pass in front of the spike.
    expect(linkedAt(170)).toBe(true);
    // The spike still produces its own constraint: a link of length s(1) whose end points are the
    // projections of the spike onto the far plane, straddling the spike.
    const s1 = separation(1, E, mu);
    let spikeLinked = false;
    for (let x = 0; x < 200; x++) {
      if (same[x] - x === s1 && same[x] > 202) spikeLinked = true;
    }
    expect(spikeLinked).toBe(true);
  });

  it('links every pixel of a smooth slope, also at a high resolution', () => {
    const w = 1200;
    const z = Float32Array.from({ length: 256 }, (_, v) => v / 255);
    const fine = levelGeometry(z, 640, 0.47);
    const row = Uint8ClampedArray.from({ length: w }, (_, x) => (x * 255) / w);
    const same = new Int32Array(w);
    linkScanline(row, same, 0, fine);
    let linked = 0;
    for (let x = 0; x < 800; x++) if (same[x] !== x) linked++;
    // A few pixels stay free where the separation shrinks by one.
    expect(linked).toBeGreaterThan(700);
  });

  it('leaves far points free where a near edge blocks the view of one eye', () => {
    const w = 1200;
    const row = new Uint8ClampedArray(w).fill(255, 600);
    const same = new Int32Array(w);
    linkScanline(row, same, 0, geometry);
    const s0 = separation(0, E, mu);
    // Just left of the edge: the far point centred there is hidden from the right eye.
    const linkedAt = (centre: number) => same[centre - (s0 >> 1)] === centre - (s0 >> 1) + s0;
    expect(linkedAt(598)).toBe(false);
    // 30 px away, both lines of sight are already in front of the edge.
    expect(linkedAt(570)).toBe(true);
    expect(linkedAt(500)).toBe(true);
  });
});
