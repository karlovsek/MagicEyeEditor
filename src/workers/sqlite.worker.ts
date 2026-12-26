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
import { createTrace } from './trace';

export type Persistence = 'opfs' | 'memory';

export interface ImportSummary {
  masks: number;
  patterns: number;
  presets: number;
  projects: number;
}

/** Called through comlink, so every method is asynchronous for the page. The database is opened on first use. */
export interface DbApi {
  init(): { persistence: Persistence };
  settingsGet(key: string): unknown;
  settingsSet(key: string, value: unknown): void;
  presetsList(): PresetRow[];
  presetsSave(name: string, params: object, id?: string): PresetRow;
  presetsRemove(id: string): void;
  assetsList(kind: AssetKind, q?: AssetQuery): AssetSummary[];
  assetsGet(kind: AssetKind, id: string): AssetRow | null;
  assetsFindByHash(kind: AssetKind, hash: string): string | null;
  assetsHashes(kind: AssetKind): string[];
  assetsInsert(kind: AssetKind, a: AssetInput): string;
  /** All rows or none, in one transaction. */
  assetsInsertMany(kind: AssetKind, rows: AssetInput[]): string[];
  /** Drops unused bundled assets that are not in `current` (hashes); returns how many. */
  assetsRemoveRetired(kind: AssetKind, current: string[]): number;
  assetsUpdate(kind: AssetKind, id: string, patch: AssetPatch): void;
  assetsRemove(kind: AssetKind, id: string): void;
  projectsList(): ProjectRow[];
  projectsGet(id: string): ProjectRow | null;
  projectsSave(p: ProjectInput): ProjectRow;
  projectsRemove(id: string): void;
  exportDatabase(): Uint8Array;
  importDatabase(bytes: Uint8Array): ImportSummary;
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

const trace = createTrace('sqlite.worker');

let sqlite3: Sqlite3;
let db: OoDb;
let lib: Library;
let persistence: Persistence = 'memory';
let snapshotTimer: ReturnType<typeof setTimeout> | null = null;
let ready: Promise<void> | null = null;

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

async function openDatabase(): Promise<void> {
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
}

const api: DbApi = {
  init: () => ({ persistence }),

  settingsGet: (key) => lib.settings.get(key, undefined),
  settingsSet: (key, value) => lib.settings.set(key, value),

  presetsList: () => lib.presets.list(),
  presetsSave: (name, params, id) => lib.presets.save(name, params, id),
  presetsRemove: (id) => lib.presets.remove(id),

  assetsList: (kind, q) => lib[kind].list(q),
  assetsGet: (kind, id) => lib[kind].get(id),
  assetsFindByHash: (kind, hash) => lib[kind].findByHash(hash),
  assetsHashes: (kind) => lib[kind].hashes(),
  assetsInsert: (kind, a) => lib[kind].insert(a),
  assetsInsertMany: (kind, rows) => lib[kind].insertMany(rows),
  assetsRemoveRetired: (kind, current) => lib[kind].removeRetired(current),
  assetsUpdate: (kind, id, patch) => lib[kind].update(id, patch),
  assetsRemove: (kind, id) => lib[kind].remove(id),

  projectsList: () => lib.projects.list(),
  projectsGet: (id) => lib.projects.get(id),
  projectsSave: (p) => lib.projects.save(p),
  projectsRemove: (id) => lib.projects.remove(id),

  exportDatabase: () => exportBytes(db),

  importDatabase(bytes) {
    const tmp = new sqlite3.oo1.DB(':memory:') as OoDb;
    try {
      deserializeInto(tmp, bytes);
      const src = new Library(new WasmSqlDriver(tmp));
      const summary: ImportSummary = { masks: 0, patterns: 0, presets: 0, projects: 0 };
      lib.db.transaction(() => {
        for (const kind of ['masks', 'patterns'] as AssetKind[]) {
          const from = src[kind];
          const to = lib[kind];
          for (const s of from.list()) {
            if (to.findByHash(s.hash)) continue;
            const row = from.get(s.id)!;
            // The copy gets new timestamps, so an edited bundled asset would look untouched and could be retired.
            const untouched = row.origin === 'bundled' && row.updated_at === row.created_at;
            to.insert({ ...row, id: to.get(row.id) ? undefined : row.id, origin: untouched ? 'bundled' : 'imported' });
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

// Wrap every method so the database is open before it runs and failures are traced, never swallowed.
const traced = Object.fromEntries(
  Object.entries(api).map(([name, fn]) => [
    name,
    async (...args: unknown[]) => {
      trace('call', name);
      try {
        await (ready ??= openDatabase());
        const result = await (fn as (...a: unknown[]) => unknown)(...args);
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
