#!/usr/bin/env node
// Generates licence-free procedural sample masks and patterns into public/assets and updates the manifest.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from './lib/png.mjs';
import { loadManifest, saveManifest, sha256Hex, upsert } from './lib/manifest.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(ROOT, 'public', 'assets');
const MANIFEST = join(ASSETS, 'manifest.json');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// ---- masks (same height fields as src/core/mask/procedural.ts) ----
const MASKS = {
  sphere: (u, v) => {
    const r = Math.hypot(u, v);
    return r >= 0.8 ? 0 : Math.sqrt(1 - (r / 0.8) ** 2);
  },
  cone: (u, v) => {
    const r = Math.hypot(u, v);
    return r >= 0.85 ? 0 : 1 - r / 0.85;
  },
  ripples: (u, v) => {
    const r = Math.hypot(u, v);
    if (r >= 0.9) return 0;
    const wave = 0.5 + 0.5 * Math.cos(r * 18);
    return (0.25 + 0.75 * wave) * (1 - r / 0.9) + 0.05;
  },
  steps: (u, v) => {
    const d = Math.max(Math.abs(u), Math.abs(v));
    if (d >= 0.9) return 0;
    return (Math.min(4, Math.floor((0.9 - d) / 0.18)) + 1) / 5;
  },
  saddle: (u, v) => {
    if (Math.abs(u) > 0.85 || Math.abs(v) > 0.85) return 0;
    return 0.15 + 0.85 * clamp01(0.5 + 0.5 * ((u * u - v * v) / 0.7225));
  },
  donut: (u, v) => {
    const d = Math.abs(Math.hypot(u, v) - 0.6);
    return d >= 0.3 ? 0 : Math.sqrt(1 - (d / 0.3) ** 2);
  },
};

function renderMask(fn, size) {
  const data = new Uint8Array(size * size);
  const half = size / 2;
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data[y * size + x] = Math.round(255 * clamp01(fn((x - c) / half, (y - c) / half)));
  }
  return data;
}

// ---- patterns (RGB tiles; every row varies so the stereogram has horizontal texture) ----
function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

const PATTERNS = {
  'colour-noise': (x, y, rng) => hsl(rng() * 360, 0.7, 0.35 + rng() * 0.4),
  plasma: (x, y, rng, s) => {
    const t = Math.sin(x / 9) + Math.sin(y / 7) + Math.sin((x + y) / 11) + Math.sin(Math.hypot(x - s / 2, y - s / 2) / 6);
    return hsl(((t + 4) / 8) * 360, 0.75, 0.45 + (rng() - 0.5) * 0.08);
  },
  'diagonal-stripes': (x, y, rng) => {
    const band = Math.floor(((x + y) % 24) / 6);
    const base = [
      [232, 71, 120],
      [255, 203, 71],
      [46, 196, 182],
      [40, 60, 110],
    ][band];
    return base.map((c) => c + (rng() - 0.5) * 40);
  },
  'checker-noise': (x, y, rng) => {
    const on = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
    const l = on ? 0.7 : 0.3;
    return hsl(on ? 45 : 215, 0.6, l + (rng() - 0.5) * 0.25);
  },
  dots: (x, y, rng, s) => {
    const cell = 16;
    const cx = (Math.floor(x / cell) + 0.5) * cell;
    const cy = (Math.floor(y / cell) + 0.5) * cell;
    const seed = mulberry32(Math.floor(x / cell) * 131 + Math.floor(y / cell) * 71 + s);
    const jitter = [(seed() - 0.5) * 6, (seed() - 0.5) * 6];
    const d = Math.hypot(x - cx - jitter[0], y - cy - jitter[1]);
    if (d < 5) return hsl(seed() * 360, 0.8, 0.5);
    return hsl(260, 0.25, 0.14 + rng() * 0.1);
  },
  marble: (x, y, rng, s) => {
    let v = 0;
    let amp = 1;
    let freq = 1 / 32;
    for (let o = 0; o < 4; o++) {
      v += amp * Math.sin(x * freq * 2 + Math.cos(y * freq * 3) * 2 + o);
      amp *= 0.5;
      freq *= 2;
    }
    const t = 0.5 + 0.5 * Math.sin(v * 3 + (x + y) / (s / 2));
    const base = 0.35 + 0.45 * t + (rng() - 0.5) * 0.06;
    return hsl(20 + t * 30, 0.35, base);
  },
};

function renderPattern(fn, size, seed) {
  const rng = mulberry32(seed);
  const data = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = fn(x, y, rng, size);
      const o = (y * size + x) * 3;
      data[o] = Math.round(Math.min(255, Math.max(0, r)));
      data[o + 1] = Math.round(Math.min(255, Math.max(0, g)));
      data[o + 2] = Math.round(Math.min(255, Math.max(0, b)));
    }
  }
  return data;
}

function title(slug) {
  return slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

mkdirSync(join(ASSETS, 'masks'), { recursive: true });
mkdirSync(join(ASSETS, 'patterns'), { recursive: true });
let entries = loadManifest(MANIFEST);

const MASK_SIZE = 512;
for (const [slug, fn] of Object.entries(MASKS)) {
  const png = encodePng({ width: MASK_SIZE, height: MASK_SIZE, channels: 1, data: renderMask(fn, MASK_SIZE) });
  const file = `assets/masks/sample-${slug}.png`;
  writeFileSync(join(ROOT, 'public', file), png);
  entries = upsert(entries, {
    id: `sample-m-${slug}`,
    kind: 'mask',
    name: title(slug),
    file,
    mime: 'image/png',
    width: MASK_SIZE,
    height: MASK_SIZE,
    sha256: sha256Hex(png),
    origin: 'sample',
    attribution: 'Procedural sample bundled with MagicEyeEditor',
    tags: ['sample', 'shape'],
  });
  console.log(`mask    ${file}`);
}

const PATTERN_SIZE = 128;
let seed = 1;
for (const [slug, fn] of Object.entries(PATTERNS)) {
  const png = encodePng({ width: PATTERN_SIZE, height: PATTERN_SIZE, channels: 3, data: renderPattern(fn, PATTERN_SIZE, seed++) });
  const file = `assets/patterns/sample-${slug}.png`;
  writeFileSync(join(ROOT, 'public', file), png);
  entries = upsert(entries, {
    id: `sample-p-${slug}`,
    kind: 'pattern',
    name: title(slug),
    file,
    mime: 'image/png',
    width: PATTERN_SIZE,
    height: PATTERN_SIZE,
    sha256: sha256Hex(png),
    origin: 'sample',
    attribution: 'Procedural sample bundled with MagicEyeEditor',
    tags: ['sample'],
  });
  console.log(`pattern ${file}`);
}

saveManifest(MANIFEST, entries);
console.log(`manifest: ${entries.length} entries → ${MANIFEST}`);
