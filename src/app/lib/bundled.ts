import type { Remote } from 'comlink';
import type { DbApi } from '@/workers/sqlite.worker';
import type { RgbaBitmap } from '@/core/mask/types';
import type { AssetInput, AssetKind } from '@/core/db';
import { bytesToRgba, fileToRgba, makeThumb } from './imageio';

export interface ManifestEntry {
  id: string;
  kind: 'pattern' | 'mask';
  name: string;
  file: string;
  mime: string;
  width: number;
  height: number;
  sha256: string;
  origin: 'esb' | 'sample';
  attribution?: string;
  rating?: number;
  sourceUrl?: string;
  tags?: string[];
}

export interface Manifest {
  version: string;
  entries: ManifestEntry[];
}

const IMPORTED_KEY = 'bundled.importedVersion';
export const THUMB_SIZE = 128;

export function assetUrl(path: string): string {
  return new URL(path, document.baseURI).toString();
}

let manifestPromise: Promise<Manifest | null> | null = null;

export async function loadManifest(): Promise<Manifest | null> {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const res = await fetch(assetUrl('assets/manifest.json'), { cache: 'no-cache' });
      if (!res.ok) return null;
      return (await res.json()) as Manifest;
    })().catch((e) => {
      manifestPromise = null;
      throw e;
    });
  }
  return manifestPromise;
}

/**
 * Reads a bundled image by its manifest id straight from its file, without waiting for the library import.
 * Library ids are generated, so callers match library rows by `entry.sha256`.
 */
export async function loadBundledImage(id: string, maxSide?: number): Promise<{ entry: ManifestEntry; rgba: RgbaBitmap } | null> {
  const manifest = await loadManifest();
  const entry = manifest?.entries.find((e) => e.id === id);
  if (!entry) return null;
  const res = await fetch(assetUrl(entry.file));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${entry.file}`);
  return { entry, rgba: await fileToRgba(await res.blob(), maxSide) };
}

/** Manifest id of the pattern applied on first run when the texture mode is `pattern`. */
export const DEFAULT_PATTERN_ID = 'sample-p-colour-noise';

/** Manifest id of the mask shown at startup. */
export const DEFAULT_MASK_ID = 'sample-m-mushrooms';

const BATCH_SIZE = 24;
const MAX_PARALLEL = 6;

/** Like `Promise.all(items.map(fn))` with at most `limit` calls running at a time. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const work = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, work));
  return results;
}

const assetKind = (entry: ManifestEntry): AssetKind => (entry.kind === 'mask' ? 'masks' : 'patterns');

/** Fetches and decodes one bundled image; null (with a warning) when that fails. */
async function readEntry(entry: ManifestEntry): Promise<AssetInput | null> {
  try {
    const res = await fetch(assetUrl(entry.file));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const rgba = await bytesToRgba(bytes, entry.mime);
    return {
      name: entry.name,
      width: rgba.width,
      height: rgba.height,
      mime: entry.mime,
      bytes,
      thumb: await makeThumb(rgba, THUMB_SIZE),
      source: entry.origin,
      source_params: null,
      tags: (entry.tags ?? []).join(','),
      favourite: 0,
      origin: 'bundled',
      attribution: entry.attribution ?? null,
      hash: entry.sha256,
    };
  } catch (e) {
    console.warn('[bundled] failed to load', entry.id, e);
    return null;
  }
}

/** Stores the rows together; if that fails, one by one so that a single bad row does not lose the others. */
async function insertRows(db: Remote<DbApi>, kind: AssetKind, rows: AssetInput[]): Promise<number> {
  if (rows.length === 0) return 0;
  try {
    return (await db.assetsInsertMany(kind, rows)).length;
  } catch (e) {
    console.warn('[bundled] batch failed, inserting one by one', e);
  }
  let added = 0;
  for (const row of rows) {
    try {
      await db.assetsInsert(kind, row);
      added++;
    } catch (e) {
      console.warn('[bundled] failed to import', row.name, e);
    }
  }
  return added;
}

/**
 * Brings the library in line with the bundled manifest once per manifest version: adds new assets and
 * removes bundled ones that were dropped from it, unless they are in use. Idempotent: entries whose
 * hash already exists are skipped. Returns the number of assets added or removed.
 */
export async function importBundledAssets(
  db: Remote<DbApi>,
  onProgress?: (done: number, total: number) => void,
  /** Called once, when the first images are in the library. */
  onFirstBatch?: () => void,
): Promise<number> {
  const manifest = await loadManifest();
  if (!manifest) return 0;
  const imported = (await db.settingsGet(IMPORTED_KEY)) as string | undefined;
  if (imported === manifest.version) return 0;

  const currentHashes = (kind: AssetKind) => manifest.entries.filter((e) => assetKind(e) === kind).map((e) => e.sha256);
  const removed =
    (await db.assetsRemoveRetired('masks', currentHashes('masks'))) + (await db.assetsRemoveRetired('patterns', currentHashes('patterns')));

  const [masks, patterns] = await Promise.all([db.assetsHashes('masks'), db.assetsHashes('patterns')]);
  const known = { masks: new Set(masks), patterns: new Set(patterns) };
  // The manifest lists some images twice under different names; the first one wins.
  const entries = manifest.entries.filter((e) => {
    const hashes = known[assetKind(e)];
    return !hashes.has(e.sha256) && hashes.add(e.sha256);
  });

  let added = 0;
  let done = 0;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const rows = await mapLimit(batch, MAX_PARALLEL, async (entry) => {
      const row = await readEntry(entry);
      onProgress?.(++done, entries.length);
      return row;
    });
    const before = added;
    for (const kind of ['masks', 'patterns'] as AssetKind[]) {
      added += await insertRows(db, kind, rows.filter((row, j): row is AssetInput => row !== null && assetKind(batch[j]) === kind));
    }
    if (before === 0 && added > 0) onFirstBatch?.();
  }
  await db.settingsSet(IMPORTED_KEY, manifest.version);
  return added + removed;
}
