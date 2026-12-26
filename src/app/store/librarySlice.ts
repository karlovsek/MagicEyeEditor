import type { AssetKind, AssetSummary } from '@/core/db';
import { maskFromRgba } from '@/core/mask/convert';
import { encodeMaskPng } from '@/core/png';
import { DEFAULT_PARAMS } from '@/core/stereogram';
import type { MaskBitmap, RgbaBitmap } from '@/core/mask/types';
import { dbWorker } from '@/app/lib/workers';
import { bytesToRgba, makeThumb, rgbaToBlob } from '@/app/lib/imageio';
import { sha256Hex } from '@/app/lib/hash';
import { DEFAULT_MASK_ID, DEFAULT_PATTERN_ID, importBundledAssets, loadBundledImage, THUMB_SIZE } from '@/app/lib/bundled';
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
   * Applies the bundled default pattern when the texture mode is `pattern` but nothing is chosen yet,
   * or switches to random dots if it cannot be loaded.
   */
  ensureDefaultPattern(): Promise<void>;
  /** Replaces the startup placeholder with the bundled default mask, unless the mask was changed meanwhile. */
  loadDefaultMask(): Promise<void>;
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
  return db.assetsInsert(kind, {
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
}

let defaultPatternLoad: Promise<void> | null = null;
/** The bundled default pattern as last applied, until its library id is known. */
let unlinkedDefault: { image: RgbaBitmap; hash: string } | null = null;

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
    void get().ensureDefaultPattern();
    await get().refreshLibrary();
    let changed = true;
    try {
      const changes = await importBundledAssets(
        dbWorker(),
        (done, total) => set({ bundledProgress: { done, total } }),
        () => void get().refreshLibrary(),
      );
      changed = changes > 0;
    } catch (e) {
      console.warn('[library] bundled import failed', e);
    } finally {
      set({ bundledProgress: null });
      if (changed) await get().refreshLibrary();
    }
    // The default pattern was applied from its file; now that it is in the library, select it there.
    await get().ensureDefaultPattern();
    if (!unlinkedDefault) return;
    const { image, hash } = unlinkedDefault;
    const id = await dbWorker().assetsFindByHash('patterns', hash);
    if (id && get().pattern === image) set({ patternId: id });
    unlinkedDefault = null;
  },

  ensureDefaultPattern() {
    const needed = () => get().params.mode === 'pattern' && !get().pattern;
    if (!needed()) return defaultPatternLoad ?? Promise.resolve();
    defaultPatternLoad ??= (async () => {
      try {
        // Read straight from the bundled file: the library import can take a while on first run.
        const loaded = await loadBundledImage(DEFAULT_PATTERN_ID);
        if (loaded && needed()) {
          unlinkedDefault = { image: loaded.rgba, hash: loaded.entry.sha256 };
          get().setPattern(loaded.rgba, null, loaded.entry.name);
        }
      } catch (e) {
        console.warn('[library] default pattern unavailable', e);
      } finally {
        defaultPatternLoad = null;
      }
      // Never leave the preview empty: fall back to random dots.
      if (needed()) get().setParams({ mode: 'random-dot' });
    })();
    return defaultPatternLoad;
  },

  async loadDefaultMask() {
    const placeholder = get().mask;
    try {
      const loaded = await loadBundledImage(DEFAULT_MASK_ID, Math.max(DEFAULT_PARAMS.width, DEFAULT_PARAMS.height));
      if (!loaded || get().mask !== placeholder) return;
      get().setMask(maskFromRgba(loaded.rgba), { name: loaded.entry.name, source: 'sample', params: { id: DEFAULT_MASK_ID } });
    } catch (e) {
      console.warn('[library] default mask unavailable', e);
    }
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
