import type { AssetKind, AssetSummary } from '@/core/db';
import { maskFromRgba } from '@/core/mask/convert';
import { encodeMaskPng } from '@/core/png';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import { dbWorker } from '@/app/lib/workers';
import { bytesToRgba, makeThumb, rgbaToBlob } from '@/app/lib/imageio';
import { sha256Hex } from '@/app/lib/hash';
import { DEFAULT_PATTERN_ID, findManifestEntry, importBundledAssets, THUMB_SIZE } from '@/app/lib/bundled';
import { downloadBytes, fileStem } from '@/app/lib/download';
import type { SliceCreator } from './types';

export type LibraryFilter = 'all' | 'favourites' | 'mine';

export interface LibrarySlice {
  patterns: AssetSummary[];
  libraryMasks: AssetSummary[];
  libraryQuery: string;
  libraryFilter: LibraryFilter;
  bundledProgress: { done: number; total: number } | null;
  libraryLoaded: boolean;
  setLibraryQuery(q: string): void;
  setLibraryFilter(f: LibraryFilter): void;
  importBundled(): Promise<void>;
  /**
   * Applies the bundled default pattern when the texture mode is `pattern` but nothing is chosen yet.
   * With `fallback` (the default) it switches to random dots if the pattern cannot be loaded.
   */
  ensureDefaultPattern(fallback?: boolean): Promise<void>;
  refreshLibrary(): Promise<void>;
  applyPattern(id: string): Promise<void>;
  applyLibraryMask(id: string): Promise<void>;
  /** Adds a library mask on top of the current one as a new layer. */
  addLibraryMaskAsLayer(id: string): Promise<void>;
  /** Both return the library id; content that is already in the library is not stored twice. */
  addAssetFile(kind: AssetKind, file: File): Promise<string>;
  saveMaskToLibrary(mask: MaskBitmap, name: string, source: string, sourceParams: Record<string, unknown> | null): Promise<string>;
  toggleFavourite(kind: AssetKind, id: string): Promise<void>;
  renameAsset(kind: AssetKind, id: string, name: string): Promise<void>;
  removeAsset(kind: AssetKind, id: string): Promise<void>;
  exportAsset(kind: AssetKind, id: string): Promise<void>;
}

function queryFor(text: string, filter: LibraryFilter) {
  return {
    text: text.trim() || undefined,
    favourite: filter === 'favourites' ? true : undefined,
    origin: filter === 'mine' ? ('user' as const) : undefined,
  };
}

async function rgbaFromAsset(kind: AssetKind, id: string): Promise<{ rgba: RgbaBitmap; name: string } | null> {
  const row = await dbWorker().assetsGet(kind, id);
  if (!row) return null;
  return { rgba: await bytesToRgba(row.bytes, row.mime), name: row.name };
}

/** Stores image file bytes as a user asset, or returns the existing asset with the same content. */
async function insertUserAsset(
  kind: AssetKind,
  bytes: Uint8Array,
  mime: string,
  meta: { name: string; source: string; sourceParams: Record<string, unknown> | null },
): Promise<string> {
  const db = dbWorker();
  const hash = await sha256Hex(bytes);
  const existing = await db.assetsFindByHash(kind, hash);
  if (existing) return existing;
  const rgba = await bytesToRgba(bytes, mime);
  const row = await db.assetsInsert(kind, {
    name: meta.name,
    width: rgba.width,
    height: rgba.height,
    mime,
    bytes,
    thumb: await makeThumb(rgba, THUMB_SIZE),
    source: meta.source,
    source_params: meta.sourceParams ? JSON.stringify(meta.sourceParams) : null,
    tags: '',
    favourite: 0,
    origin: 'user',
    attribution: null,
    hash,
  });
  return row.id;
}

let defaultPatternInFlight = false;
let searchTimer: ReturnType<typeof setTimeout> | null = null;

export const createLibrarySlice: SliceCreator<LibrarySlice> = (set, get) => ({
  patterns: [],
  libraryMasks: [],
  libraryQuery: '',
  libraryFilter: 'all',
  bundledProgress: null,
  libraryLoaded: false,

  setLibraryQuery(q) {
    set({ libraryQuery: q });
    // Every refresh reloads all matching thumbnails, so wait for a pause in typing.
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => void get().refreshLibrary(), 150);
  },
  setLibraryFilter(f) {
    set({ libraryFilter: f });
    void get().refreshLibrary();
  },

  async importBundled() {
    await get().refreshLibrary();
    let changed = true;
    try {
      const added = await importBundledAssets(dbWorker(), (done, total) => {
        set({ bundledProgress: { done, total } });
        if (done % 25 === 0) {
          void get().refreshLibrary();
          // The default pattern is usually imported early; show it as soon as it exists.
          void get().ensureDefaultPattern(false);
        }
      });
      changed = added > 0;
    } catch (e) {
      console.warn('[library] bundled import failed', e);
    } finally {
      set({ bundledProgress: null });
      if (changed) await get().refreshLibrary();
    }
    await get().ensureDefaultPattern();
  },

  async ensureDefaultPattern(fallback = true) {
    const { params, patternId } = get();
    if (params.mode !== 'pattern' || patternId || defaultPatternInFlight) return;
    defaultPatternInFlight = true;
    try {
      const entry = await findManifestEntry(DEFAULT_PATTERN_ID);
      const id = entry ? await dbWorker().assetsFindByHash('patterns', entry.sha256) : null;
      if (id) {
        await get().applyPattern(id);
        if (get().patternId) return;
      }
    } catch (e) {
      console.warn('[library] default pattern unavailable', e);
    } finally {
      defaultPatternInFlight = false;
    }
    // Never leave the preview empty: fall back to random dots.
    if (fallback && get().params.mode === 'pattern' && !get().patternId) get().setParams({ mode: 'random-dot' });
  },

  async refreshLibrary() {
    const db = dbWorker();
    const q = queryFor(get().libraryQuery, get().libraryFilter);
    const [patterns, libraryMasks] = await Promise.all([db.assetsList('patterns', q), db.assetsList('masks', q)]);
    set({ patterns, libraryMasks, libraryLoaded: true });
  },

  async applyPattern(id) {
    const loaded = await rgbaFromAsset('patterns', id);
    if (!loaded) return;
    get().setPattern(loaded.rgba, id, loaded.name);
    if (get().params.mode !== 'pattern') get().setParams({ mode: 'pattern' });
  },

  async applyLibraryMask(id) {
    const loaded = await rgbaFromAsset('masks', id);
    if (!loaded) return;
    get().setMask(maskFromRgba(loaded.rgba), { name: loaded.name, source: 'library', params: null, id });
  },

  async addLibraryMaskAsLayer(id) {
    const loaded = await rgbaFromAsset('masks', id);
    if (loaded) get().addLayer(maskFromRgba(loaded.rgba), loaded.name);
  },

  async addAssetFile(kind, file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const id = await insertUserAsset(kind, bytes, file.type || 'image/png', { name: fileStem(file.name), source: 'import', sourceParams: null });
    await get().refreshLibrary();
    return id;
  },

  async saveMaskToLibrary(mask, name, source, sourceParams) {
    const id = await insertUserAsset('masks', encodeMaskPng(mask), 'image/png', { name, source, sourceParams });
    await get().refreshLibrary();
    return id;
  },

  async toggleFavourite(kind, id) {
    const list = kind === 'patterns' ? get().patterns : get().libraryMasks;
    const row = list.find((r) => r.id === id);
    if (!row) return;
    await dbWorker().assetsUpdate(kind, id, { favourite: row.favourite ? 0 : 1 });
    await get().refreshLibrary();
  },

  async renameAsset(kind, id, name) {
    await dbWorker().assetsUpdate(kind, id, { name });
    await get().refreshLibrary();
    if (kind === 'masks' && get().maskId === id) set({ maskName: name });
    if (kind === 'patterns' && get().patternId === id) set({ patternName: name });
  },

  async removeAsset(kind, id) {
    await dbWorker().assetsRemove(kind, id);
    if (kind === 'patterns' && get().patternId === id) get().setPattern(null, null, null);
    if (kind === 'masks' && get().maskId === id) set({ maskId: null });
    await get().refreshLibrary();
  },

  async exportAsset(kind, id) {
    const row = await dbWorker().assetsGet(kind, id);
    if (!row) return;
    const safe = row.name.replace(/[^\w.-]+/g, '_') || row.id;
    if (row.mime === 'image/png') {
      downloadBytes(row.bytes, `${safe}.png`, 'image/png');
    } else {
      // Normalise everything else to PNG so masks stay lossless from here on.
      const rgba = await bytesToRgba(row.bytes, row.mime);
      downloadBytes(await rgbaToBlob(rgba, 'image/png'), `${safe}.png`, 'image/png');
    }
  },
});
