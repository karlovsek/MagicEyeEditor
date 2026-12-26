#!/usr/bin/env node
// Downloads the top-rated patterns and masks from the easystereogrambuilder.com gallery into
// public/assets and records them in the manifest. Safe to re-run: existing files are kept, and
// gallery images that are no longer among the top-rated ones are removed.
//
//   node scripts/fetch-assets.mjs [--patterns N] [--masks N] [--concurrency N]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { fetchWithRetry, mapLimit } from './lib/http.mjs';
import { jpegSize } from './lib/jpeg.mjs';
import { pngSize } from './lib/png.mjs';
import { loadManifest, pruneGallery, saveManifest, sha256Hex, upsert } from './lib/manifest.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(ROOT, 'public', 'assets');
const MANIFEST = join(ASSETS, 'manifest.json');
const BASE = 'https://s3.amazonaws.com/easystereogrambuilder-prod/data';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : Number(args[i + 1]);
};
const TOP_MASKS = flag('masks', 10);
const TOP_PATTERNS = flag('patterns', 10);
const CONCURRENCY = flag('concurrency', 4);

/** @param {1|2} type 1 = masks, 2 = patterns */
async function loadCatalog(type) {
  const bytes = await fetchWithRetry(`${BASE}/data/highRated/${type}.json.gz`);
  // fetch() may already have applied Content-Encoding: gzip; only gunzip when the magic bytes are present.
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const text = (isGzip ? gunzipSync(bytes) : Buffer.from(bytes)).toString('utf8');
  return JSON.parse(text);
}

const IMAGE_PATHS = (type, id) => [`${BASE}/gallery/${type}/${id}/f.jpg`, `${BASE}/data/gallery/${type}/${id}/f.jpg`];

async function downloadImage(type, id) {
  let lastError;
  for (const url of IMAGE_PATHS(type, id)) {
    try {
      return { bytes: await fetchWithRetry(url), url };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

function sniff(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { mime: 'image/jpeg', ext: 'jpg', size: jpegSize(bytes) };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { mime: 'image/png', ext: 'png', size: pngSize(bytes) };
  return null;
}

async function processItem(item, kind, type, entries) {
  const dir = join(ASSETS, kind === 'mask' ? 'masks' : 'patterns');
  const stem = `esb-${item.I}`;
  const existing = ['jpg', 'png'].map((ext) => join(dir, `${stem}.${ext}`)).find((p) => existsSync(p));
  let bytes;
  let url = IMAGE_PATHS(type, item.I)[0];
  if (existing) {
    bytes = new Uint8Array(readFileSync(existing));
  } else {
    ({ bytes, url } = await downloadImage(type, item.I));
  }
  const info = sniff(bytes);
  if (!info || !info.size) throw new Error(`unrecognised image for ${kind} ${item.I}`);
  const file = `assets/${kind === 'mask' ? 'masks' : 'patterns'}/${stem}.${info.ext}`;
  if (!existing) writeFileSync(join(ROOT, 'public', file), bytes);
  entries.value = upsert(entries.value, {
    id: `esb-${kind === 'mask' ? 'm' : 'p'}-${item.I}`,
    kind,
    name: String(item.N ?? stem).trim() || stem,
    file,
    mime: info.mime,
    width: info.size.width,
    height: info.size.height,
    sha256: sha256Hex(bytes),
    origin: 'esb',
    attribution: `easystereogrambuilder.com gallery${item.U ? `, uploaded by ${item.U}` : ''}`,
    rating: typeof item.R === 'number' ? item.R : undefined,
    sourceUrl: url,
    tags: ['community'],
  });
  return existing ? 'kept' : 'downloaded';
}

async function main() {
  mkdirSync(join(ASSETS, 'masks'), { recursive: true });
  mkdirSync(join(ASSETS, 'patterns'), { recursive: true });
  const entries = { value: loadManifest(MANIFEST) };

  console.log('Loading catalogs…');
  const [masks, patterns] = await Promise.all([loadCatalog(1), loadCatalog(2)]);
  console.log(`  ${masks.length} masks, ${patterns.length} patterns in the catalogs`);

  const topRated = (items, n) => [...items].sort((a, b) => (b.R ?? 0) - (a.R ?? 0)).slice(0, n);
  const jobs = [
    ...topRated(patterns, TOP_PATTERNS).map((item) => ({ item, kind: 'pattern', type: 2 })),
    ...topRated(masks, TOP_MASKS).map((item) => ({ item, kind: 'mask', type: 1 })),
  ];

  const stats = { downloaded: 0, kept: 0, failed: 0 };
  await mapLimit(jobs, CONCURRENCY, async ({ item, kind, type }, i) => {
    try {
      const r = await processItem(item, kind, type, entries);
      stats[r]++;
      if ((i + 1) % 20 === 0) console.log(`  ${i + 1}/${jobs.length}`);
    } catch (e) {
      stats.failed++;
      console.warn(`  ! ${kind} ${item.I} (${item.N}): ${e.message}`);
    }
  });

  const { kept, removed } = pruneGallery(entries.value, { mask: TOP_MASKS, pattern: TOP_PATTERNS });
  saveManifest(MANIFEST, kept);
  for (const e of removed) rmSync(join(ROOT, 'public', e.file), { force: true });
  console.log(
    `Done: ${stats.downloaded} downloaded, ${stats.kept} kept, ${stats.failed} failed, ${removed.length} removed. Manifest has ${kept.length} entries.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
