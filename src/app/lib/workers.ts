import { wrap, type Remote } from 'comlink';
import type { StereogramApi } from '@/workers/stereogram.worker';
import type { DbApi } from '@/workers/sqlite.worker';
import type { DepthApi } from '@/workers/depth.worker';

let stereogram: Remote<StereogramApi> | null = null;
let db: Remote<DbApi> | null = null;
let depth: Remote<DepthApi> | null = null;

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

/** `?mock-ml` in the URL swaps the ML models for deterministic fakes (no weights needed). */
export function isMockMl(): boolean {
  return typeof location !== 'undefined' && /[?&]mock-ml\b/.test(location.search);
}

export function modelsBaseUrl(): string {
  return new URL('models/', document.baseURI).toString();
}

/** Lazily-created singleton ML worker (depth estimation and segmentation). */
export function depthWorker(): Remote<DepthApi> {
  if (!depth) {
    const w = new Worker(new URL('../../workers/depth.worker.ts', import.meta.url), { type: 'module' });
    depth = wrap<DepthApi>(w);
    void depth.configure({ baseUrl: modelsBaseUrl(), mock: isMockMl() });
  }
  return depth;
}
