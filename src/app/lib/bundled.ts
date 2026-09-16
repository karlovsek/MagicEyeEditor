import type { Remote } from 'comlink';
import type { DbApi } from '@/workers/sqlite.worker';
import type { AssetKind } from '@/core/db';
import { fileToRgba, makeThumb } from './imageio';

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

/** Looks up a bundled asset by its manifest id (library ids are generated, so callers match by hash). */
export async function findManifestEntry(id: string): Promise<ManifestEntry | null> {
  const manifest = await loadManifest();
  return manifest?.entries.find((e) => e.id === id) ?? null;
}

/** Manifest id of the pattern applied on first run when the texture mode is `pattern`. */
export const DEFAULT_PATTERN_ID = 'sample-p-colour-noise';

/**
 * Copies the bundled manifest assets into the library once per manifest version.
 * Idempotent: entries whose hash already exists are skipped.
 */
export async function importBundledAssets(
  db: Remote<DbApi>,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const manifest = await loadManifest();
  if (!manifest) return 0;
  const imported = (await db.settingsGet(IMPORTED_KEY)) as string | undefined;
  if (imported === manifest.version) return 0;

  let added = 0;
  const total = manifest.entries.length;
  for (let i = 0; i < total; i++) {
    const entry = manifest.entries[i];
    const kind: AssetKind = entry.kind === 'mask' ? 'masks' : 'patterns';
    try {
      if (await db.assetsFindByHash(kind, entry.sha256)) continue;
      const res = await fetch(assetUrl(entry.file));
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      const rgba = await fileToRgba(new Blob([bytes as BlobPart], { type: entry.mime }));
      const thumb = await makeThumb(rgba, THUMB_SIZE);
      await db.assetsInsert(kind, {
        name: entry.name,
        width: rgba.width,
        height: rgba.height,
        mime: entry.mime,
        bytes,
        thumb,
        source: entry.origin,
        source_params: null,
        tags: (entry.tags ?? []).join(','),
        favourite: 0,
        origin: 'bundled',
        attribution: entry.attribution ?? null,
        hash: entry.sha256,
      });
      added++;
    } catch (e) {
      console.warn('[bundled] failed to import', entry.id, e);
    } finally {
      onProgress?.(i + 1, total);
    }
  }
  await db.settingsSet(IMPORTED_KEY, manifest.version);
  return added;
}
