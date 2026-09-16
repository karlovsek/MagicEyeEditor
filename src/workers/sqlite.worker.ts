import { expose } from 'comlink';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import {
  Library,
  type AssetInput,
  type AssetKind,
  type AssetPatch,
  type AssetQuery,
  type AssetRow,
  type AssetSummary,
  type PresetRow,
  type ProjectInput,
  type ProjectRow,
} from '@/core/db';
import { WasmSqlDriver, type OoDb } from './wasmDriver';
import { idbClear, idbLoad, idbSave } from './idbSnapshot';

export type Persistence = 'opfs' | 'memory';

export interface ImportSummary {
  masks: number;
  patterns: number;
  presets: number;
  projects: number;
}

export interface DbApi {
  init(): Promise<{ persistence: Persistence }>;
  settingsGet(key: string): Promise<unknown>;
  settingsSet(key: string, value: unknown): Promise<void>;
  settingsAll(): Promise<Record<string, unknown>>;
  presetsList(): Promise<PresetRow[]>;
  presetsSave(name: string, params: object, id?: string): Promise<PresetRow>;
  presetsRemove(id: string): Promise<void>;
  assetsList(kind: AssetKind, q?: AssetQuery): Promise<AssetSummary[]>;
  assetsGet(kind: AssetKind, id: string): Promise<AssetRow | null>;
  assetsFindByHash(kind: AssetKind, hash: string): Promise<string | null>;
  assetsInsert(kind: AssetKind, a: AssetInput): Promise<AssetRow>;
  assetsUpdate(kind: AssetKind, id: string, patch: AssetPatch): Promise<void>;
  assetsRemove(kind: AssetKind, id: string): Promise<void>;
  assetsCount(kind: AssetKind): Promise<number>;
  assetsTags(kind: AssetKind): Promise<string[]>;
  projectsList(): Promise<ProjectRow[]>;
  projectsGet(id: string): Promise<ProjectRow | null>;
  projectsSave(p: ProjectInput): Promise<ProjectRow>;
  projectsRemove(id: string): Promise<void>;
  exportDatabase(): Promise<Uint8Array>;
  importDatabase(bytes: Uint8Array): Promise<ImportSummary>;
  /** Drops every table and re-creates the schema. */
  resetDatabase(): Promise<void>;
}

// The sqlite-wasm typings are partial; keep our own narrow view of what we call.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sqlite3 = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const DB_FILE = '/library.sqlite3';
const POOL_NAME = 'magiceye';

// Diagnostics channel: the page mirrors these into its console (see app/lib/workers.ts).
const log = new BroadcastChannel('magiceye-worker-log');
function trace(...args: unknown[]): void {
  log.postMessage(['sqlite.worker', ...args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : a))]);
}
self.addEventListener('error', (e) => trace('error', e.message));
self.addEventListener('unhandledrejection', (e) => trace('unhandledrejection', String(e.reason)));

let sqlite3: Sqlite3;
let db: OoDb;
let lib: Library;
let persistence: Persistence = 'memory';
let snapshotTimer: ReturnType<typeof setTimeout> | null = null;
let ready: Promise<{ persistence: Persistence }> | null = null;

function exportBytes(target: OoDb): Uint8Array {
  return sqlite3.capi.sqlite3_js_db_export(target.pointer) as Uint8Array;
}

function deserializeInto(target: OoDb, bytes: Uint8Array): void {
  const p = sqlite3.wasm.allocFromTypedArray(bytes);
  const rc = sqlite3.capi.sqlite3_deserialize(
    target.pointer,
    'main',
    p,
    bytes.length,
    bytes.length,
    sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE,
  );
  if (rc !== 0) throw new Error(`sqlite3_deserialize failed with code ${rc}`);
}

function scheduleSnapshot(): void {
  if (persistence !== 'memory') return;
  if (snapshotTimer) clearTimeout(snapshotTimer);
  snapshotTimer = setTimeout(() => {
    snapshotTimer = null;
    idbSave(exportBytes(db)).catch((e) => console.warn('[sqlite.worker] snapshot failed', e));
  }, 500);
}

async function openDatabase(): Promise<{ persistence: Persistence }> {
  trace('init: loading sqlite3');
  sqlite3 = await sqlite3InitModule();
  trace('init: sqlite3 version', sqlite3.version?.libVersion);
  try {
    // A reload can race the previous page's worker, which still holds the OPFS access handles for a
    // moment; retry briefly before giving up on persistence.
    let poolUtil: Loose = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 6 && !poolUtil; attempt++) {
      try {
        poolUtil = await sqlite3.installOpfsSAHPoolVfs({ name: POOL_NAME, initialCapacity: 4 });
      } catch (e) {
        lastError = e;
        if (!/Access Handle|NoModificationAllowed/i.test(String(e))) throw e;
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    if (!poolUtil) throw lastError;
    db = new poolUtil.OpfsSAHPoolDb(DB_FILE) as OoDb;
    persistence = 'opfs';
    trace('init: opened OPFS pool database');
  } catch (e) {
    trace('init: OPFS unavailable, using memory + IndexedDB snapshot', e);
    db = new sqlite3.oo1.DB(':memory:') as OoDb;
    persistence = 'memory';
    const snap = await idbLoad().catch(() => null);
    if (snap && snap.length > 0) deserializeInto(db, snap);
  }
  lib = new Library(new WasmSqlDriver(db, scheduleSnapshot));
  trace('init: migrated, ready');
  return { persistence };
}

async function ensure(): Promise<Library> {
  if (!ready) ready = openDatabase();
  await ready;
  return lib;
}

function repo(kind: AssetKind) {
  return kind === 'masks' ? lib.masks : lib.patterns;
}

const api: DbApi = {
  init() {
    if (!ready) ready = openDatabase();
    return ready;
  },

  async settingsGet(key) {
    return (await ensure()).settings.get(key, undefined);
  },
  async settingsSet(key, value) {
    (await ensure()).settings.set(key, value);
  },
  async settingsAll() {
    return (await ensure()).settings.all();
  },

  async presetsList() {
    return (await ensure()).presets.list();
  },
  async presetsSave(name, params, id) {
    return (await ensure()).presets.save(name, params, id);
  },
  async presetsRemove(id) {
    (await ensure()).presets.remove(id);
  },

  async assetsList(kind, q) {
    await ensure();
    return repo(kind).list(q);
  },
  async assetsGet(kind, id) {
    await ensure();
    return repo(kind).get(id);
  },
  async assetsFindByHash(kind, hash) {
    await ensure();
    return repo(kind).findByHash(hash);
  },
  async assetsInsert(kind, a) {
    await ensure();
    return repo(kind).insert(a);
  },
  async assetsUpdate(kind, id, patch) {
    await ensure();
    repo(kind).update(id, patch);
  },
  async assetsRemove(kind, id) {
    await ensure();
    repo(kind).remove(id);
  },
  async assetsCount(kind) {
    await ensure();
    return repo(kind).count();
  },
  async assetsTags(kind) {
    await ensure();
    return repo(kind).tags();
  },

  async projectsList() {
    return (await ensure()).projects.list();
  },
  async projectsGet(id) {
    return (await ensure()).projects.get(id);
  },
  async projectsSave(p) {
    return (await ensure()).projects.save(p);
  },
  async projectsRemove(id) {
    (await ensure()).projects.remove(id);
  },

  async exportDatabase() {
    await ensure();
    return exportBytes(db);
  },

  async importDatabase(bytes) {
    await ensure();
    const tmp = new sqlite3.oo1.DB(':memory:') as OoDb;
    try {
      deserializeInto(tmp, bytes);
      const src = new Library(new WasmSqlDriver(tmp));
      const summary: ImportSummary = { masks: 0, patterns: 0, presets: 0, projects: 0 };
      lib.db.transaction(() => {
        for (const kind of ['masks', 'patterns'] as AssetKind[]) {
          const from = kind === 'masks' ? src.masks : src.patterns;
          const to = repo(kind);
          for (const s of from.list()) {
            if (to.findByHash(s.hash)) continue;
            const row = from.get(s.id)!;
            to.insert({ ...row, id: to.get(row.id) ? undefined : row.id, origin: row.origin === 'bundled' ? 'bundled' : 'imported' });
            summary[kind]++;
          }
        }
        const existingPresetNames = new Set(lib.presets.list().map((p) => p.name));
        for (const p of src.presets.list()) {
          if (existingPresetNames.has(p.name)) continue;
          lib.presets.save(p.name, JSON.parse(p.params), lib.presets.get(p.id) ? undefined : p.id);
          summary.presets++;
        }
        for (const p of src.projects.list()) {
          if (lib.projects.get(p.id)) continue;
          lib.projects.save(p);
          summary.projects++;
        }
      });
      scheduleSnapshot();
      return summary;
    } finally {
      tmp.close();
    }
  },

  async resetDatabase() {
    await ensure();
    lib.db.transaction(() => {
      for (const t of ['settings', 'presets', 'masks', 'patterns', 'projects', 'schema_version']) {
        lib.db.run(`DROP TABLE IF EXISTS ${t}`);
      }
    });
    lib = new Library(new WasmSqlDriver(db, scheduleSnapshot));
    if (persistence === 'memory') await idbClear().catch(() => {});
    scheduleSnapshot();
  },
};

// Wrap every method so failures are traced and never silently swallowed.
const traced = Object.fromEntries(
  Object.entries(api).map(([name, fn]) => [
    name,
    async (...args: unknown[]) => {
      trace('call', name);
      try {
        const result = await (fn as (...a: unknown[]) => Promise<unknown>)(...args);
        trace('done', name);
        return result;
      } catch (e) {
        trace('failed', name, e);
        throw e;
      }
    },
  ]),
) as unknown as DbApi;

expose(traced);
