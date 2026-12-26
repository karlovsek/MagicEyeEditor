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
    // A far pixel whose partner would fall exactly on the spike must not be linked with period s(0)
    // to a spike pixel: if it links at all, the partner is a far pixel.
    for (let x = 200 - s0; x < 203 - s0; x++) {
      const partner = same[x];
      if (partner !== x) expect(row[partner]).toBe(0);
    }
    // The spike still produces its own constraint: a link of length s(1) whose end points are the
    // projections of the spike onto the far plane, straddling the spike.
    const s1 = separation(1, E, mu);
    let spikeLinked = false;
    for (let x = 0; x < 200; x++) {
      if (same[x] - x === s1 && same[x] > 202) spikeLinked = true;
    }
    expect(spikeLinked).toBe(true);
  });
});
