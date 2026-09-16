import { wrap, type Remote } from 'comlink';
import type { StereogramApi } from '@/workers/stereogram.worker';
import type { DbApi } from '@/workers/sqlite.worker';

let stereogram: Remote<StereogramApi> | null = null;
let db: Remote<DbApi> | null = null;

/** Lazily-created singleton render worker. */
export function stereogramWorker(): Remote<StereogramApi> {
  if (!stereogram) {
    const w = new Worker(new URL('../../workers/stereogram.worker.ts', import.meta.url), { type: 'module' });
    stereogram = wrap<StereogramApi>(w);
  }
  return stereogram;
}

let logChannel: BroadcastChannel | null = null;

/** Mirrors worker diagnostics into the page console (workers' own console output is easy to miss). */
function attachWorkerLog(): void {
  if (logChannel || typeof BroadcastChannel === 'undefined') return;
  logChannel = new BroadcastChannel('magiceye-worker-log');
  logChannel.onmessage = (e) => {
    const [source, ...rest] = e.data as unknown[];
    console.debug(`[${String(source)}]`, ...rest);
  };
}

/** Lazily-created singleton SQLite worker. */
export function dbWorker(): Remote<DbApi> {
  if (!db) {
    attachWorkerLog();
    const w = new Worker(new URL('../../workers/sqlite.worker.ts', import.meta.url), { type: 'module' });
    db = wrap<DbApi>(w);
  }
  return db;
}
